import "server-only";
import * as Sentry from "@sentry/nextjs";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { isMissingColumnError } from "@/lib/audit";
import { fetchAllRows } from "@/lib/fetch-all";
import { countVotes, type VoteCounts, type VoteValue } from "@/lib/community-rules";

// 커뮤니티 기능(사진·투표·댓글)의 DB 부분은 db/migrations/20261206_sales_and_community.sql 로 추가된다.
// 운영 DB에 아직 없으면 게시판은 지금처럼(글만) 보이고, 새 기능은 숨긴다 — 오류 화면을 내지 않는다.
//   PGRST205 / 42P01 = 테이블 없음,  PGRST204 / 42703 = 컬럼 없음

type DbError = { code?: string | null; message?: string | null } | null;
export const isMissingTable = (error: DbError) => !!error && (error.code === "PGRST205" || error.code === "42P01");

export const PHOTO_BUCKET = "review-photos"; // 탈퇴 시 `${userId}/` 폴더를 통째로 지우는 기존 버킷을 같이 쓴다

export async function photosColumnReady(): Promise<boolean> {
  const { error } = await supabaseAdmin.from("posts").select("photo_urls").limit(1);
  return !isMissingColumnError(error, "photo_urls");
}

// 글 목록·상세를 읽는다. photo_urls 컬럼이 없으면 그 컬럼만 빼고 다시 읽는다.
export async function selectPosts<T>(
  columns: string,
  build: (cols: string) => PromiseLike<{ data: unknown; error: DbError }>
): Promise<{ data: T | null; photos: boolean }> {
  const first = await build(`${columns}, photo_urls`);
  if (!first.error) return { data: first.data as T, photos: true };
  if (!isMissingColumnError(first.error, "photo_urls")) {
    Sentry.captureException(new Error(`posts read failed (${first.error.code ?? "no-code"})`));
    return { data: null, photos: false };
  }
  const retry = await build(columns);
  return { data: (retry.error ? null : retry.data) as T | null, photos: false };
}

export async function fetchVoteCounts(postIds: string[]): Promise<{ ready: boolean; counts: Map<string, VoteCounts> }> {
  const probe = await supabaseAdmin.from("post_votes").select("post_id").limit(1);
  if (isMissingTable(probe.error)) return { ready: false, counts: new Map() };
  if (postIds.length === 0) return { ready: true, counts: new Map() };
  const rows = await fetchAllRows<{ post_id: string; value: number }>("post votes", (from, to) =>
    supabaseAdmin.from("post_votes").select("post_id, value").in("post_id", postIds).order("post_id").order("user_id").range(from, to)
  );
  return { ready: true, counts: countVotes(rows) };
}

export async function fetchMyVote(userId: string, postId: string): Promise<VoteValue | null> {
  const { data, error } = await supabaseAdmin
    .from("post_votes")
    .select("value")
    .eq("post_id", postId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) return null;
  return data.value === 1 || data.value === -1 ? (data.value as VoteValue) : null;
}

export async function fetchCommentCounts(postIds: string[]): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (postIds.length === 0) return map;
  const probe = await supabaseAdmin.from("post_comments").select("id").limit(1);
  if (probe.error) return map;
  const rows = await fetchAllRows<{ post_id: string }>("post comment counts", (from, to) =>
    supabaseAdmin.from("post_comments").select("post_id").in("post_id", postIds).order("id").range(from, to)
  );
  for (const r of rows) map.set(r.post_id, (map.get(r.post_id) ?? 0) + 1);
  return map;
}

export type CommentRow = { id: string; body: string; created_at: string; user_id: string; users: { nickname: string } | null };

export async function fetchComments(postId: string): Promise<{ ready: boolean; comments: CommentRow[] }> {
  const { data, error } = await supabaseAdmin
    .from("post_comments")
    .select("id, body, created_at, user_id, users(nickname)")
    .eq("post_id", postId)
    .order("created_at", { ascending: true })
    .limit(500);
  if (isMissingTable(error)) return { ready: false, comments: [] };
  return { ready: !error, comments: (data ?? []) as unknown as CommentRow[] };
}

// 공개 URL(.../storage/v1/object/public/review-photos/<경로>)에서 버킷 안 경로만 꺼낸다. 형식이 다르면 null.
export function photoPathFromUrl(url: string): string | null {
  const marker = `/storage/v1/object/public/${PHOTO_BUCKET}/`;
  const at = url.indexOf(marker);
  if (at < 0) return null;
  const path = decodeURIComponent(url.slice(at + marker.length));
  return path && !path.includes("..") ? path : null;
}

export async function removePhotos(urls: string[]): Promise<void> {
  const paths = urls.map(photoPathFromUrl).filter((p): p is string => !!p);
  if (paths.length === 0) return;
  const { error } = await supabaseAdmin.storage.from(PHOTO_BUCKET).remove(paths);
  if (error) Sentry.captureException(new Error(`post photo cleanup failed: ${error.message}`));
}

// 클라이언트가 보낸 Content-Type만 믿지 않고, 파일 앞부분(매직 바이트)이 실제 JPEG/PNG/WebP인지 확인한다.
const ALLOWED_PHOTO_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export async function checkPhoto(file: File): Promise<{ ok: true; ext: string } | { ok: false; error: string }> {
  const ext = ALLOWED_PHOTO_TYPES[file.type];
  if (!ext) return { ok: false, error: "写真はJPEG・PNG・WebP形式のみ対応しています。" };
  if (file.size > MAX_PHOTO_BYTES) return { ok: false, error: "写真のサイズは5MB以内にしてください。" };
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
  const isWebp =
    head[0] === 0x52 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x46 &&
    head[8] === 0x57 && head[9] === 0x45 && head[10] === 0x42 && head[11] === 0x50;
  if (!(isJpeg || isPng || isWebp)) return { ok: false, error: "写真はJPEG・PNG・WebP形式のみ対応しています。" };
  return { ok: true, ext };
}

// ---- 신고 ----------------------------------------------------------------------------------------
export async function reportsReady(): Promise<boolean> {
  const { error } = await supabaseAdmin.from("post_reports").select("id").limit(1);
  return !isMissingTable(error);
}

// 이 회원이 이미 신고한 대상들("post:<id>" / "comment:<id>").
export async function fetchMyReportKeys(userId: string, targetIds: string[]): Promise<Set<string>> {
  const keys = new Set<string>();
  if (targetIds.length === 0) return keys;
  const { data, error } = await supabaseAdmin
    .from("post_reports")
    .select("target_type, target_id")
    .eq("reporter_id", userId)
    .in("target_id", targetIds);
  if (error) return keys;
  for (const r of (data ?? []) as { target_type: string; target_id: string }[]) keys.add(`${r.target_type}:${r.target_id}`);
  return keys;
}

// ---- 삭제(게시판·관리자 공통) ----------------------------------------------------------------------
// 글을 지우면 댓글·투표는 DB가 함께 지운다(FK). 사진 파일, 번역 캐시, 신고 기록은 여기서 정리한다.
export async function deletePostCascade(postId: string, forget: (texts: (string | null | undefined)[]) => Promise<void>): Promise<boolean> {
  const { data: post } = await supabaseAdmin.from("posts").select("*").eq("id", postId).maybeSingle();
  if (!post) return false;
  const { data: comments } = await supabaseAdmin.from("post_comments").select("id, body").eq("post_id", postId);
  const commentRows = (comments ?? []) as { id: string; body: string }[];
  const { error } = await supabaseAdmin.from("posts").delete().eq("id", postId);
  if (error) return false;
  await removePhotos(Array.isArray(post.photo_urls) ? post.photo_urls : []);
  await forget([post.title, post.body, ...commentRows.map((c) => c.body)]);
  await supabaseAdmin.from("post_reports").delete().eq("target_type", "post").eq("target_id", postId);
  if (commentRows.length > 0) {
    await supabaseAdmin.from("post_reports").delete().eq("target_type", "comment").in("target_id", commentRows.map((c) => c.id));
  }
  return true;
}

export async function deleteCommentCascade(commentId: string, forget: (texts: (string | null | undefined)[]) => Promise<void>): Promise<boolean> {
  const { data: comment } = await supabaseAdmin.from("post_comments").select("body").eq("id", commentId).maybeSingle();
  if (!comment) return false;
  const { error } = await supabaseAdmin.from("post_comments").delete().eq("id", commentId);
  if (error) return false;
  await forget([comment.body]);
  await supabaseAdmin.from("post_reports").delete().eq("target_type", "comment").eq("target_id", commentId);
  return true;
}
