"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getIsAdmin } from "@/lib/admin";
import { isBoardCategory, DEFAULT_BOARD_CATEGORY } from "@/lib/board-categories";
import { isRateLimited } from "@/lib/rate-limit";
import { forgetTranslations } from "@/i18n/content";
import { checkComment, cleanReportDetail, isReportReason, isVoteValue, MAX_POST_PHOTOS, nextVote } from "@/lib/community-rules";
import {
  checkPhoto,
  deleteCommentCascade,
  deletePostCascade,
  fetchMyVote,
  PHOTO_BUCKET,
  photosColumnReady,
  removePhotos,
} from "@/lib/community";
import { sendLinePush, textMessage } from "@/lib/line-push";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://japan-coupon-five.vercel.app";

export type PostFormState = { error?: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HOUR = 60 * 60 * 1000;

export async function createPost(
  _prevState: PostFormState,
  formData: FormData
): Promise<PostFormState> {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login?callbackUrl=%2Fboard%2Fwrite");
  }
  const userId = session.user.id;

  const title = (formData.get("title") as string)?.trim();
  const body = (formData.get("body") as string)?.trim();
  const categoryInput = formData.get("category");
  const category = isBoardCategory(categoryInput) ? categoryInput : DEFAULT_BOARD_CATEGORY;

  if (!title) return { error: "タイトルを入力してください。" };
  if (title.length > 100) return { error: "タイトルは100文字以内で入力してください。" };
  if (!body) return { error: "本文を入力してください。" };
  if (body.length > 2000) return { error: "本文は2000文字以内で入力してください。" };

  // 사진(선택, 최대 4장): 올리기 전에 전부 검사한다. 하나라도 틀리면 아무것도 올리지 않는다.
  const photos = formData.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  if (photos.length > MAX_POST_PHOTOS) return { error: "写真は最大4枚までです。" };
  const exts: string[] = [];
  for (const photo of photos) {
    const checked = await checkPhoto(photo);
    if (!checked.ok) return { error: checked.error };
    exts.push(checked.ext);
  }
  if (photos.length > 0 && !(await photosColumnReady())) {
    return { error: "写真の投稿は準備中です。写真なしで投稿してください。" };
  }

  // 누구나 가입해서 쓸 수 있는 공개 게시판이라, 광고성 도배를 막기 위해 1시간에 5건까지만 허용한다.
  if (await isRateLimited(`post:user:${userId}`, { max: 5, windowMs: HOUR, lockMs: HOUR })) {
    return { error: "投稿の回数が多すぎます。しばらくしてからもう一度お試しください。" };
  }

  const photoUrls: string[] = [];
  for (const [i, photo] of photos.entries()) {
    const path = `${userId}/post-${Date.now()}-${i}.${exts[i]}`;
    const { error: uploadError } = await supabaseAdmin.storage
      .from(PHOTO_BUCKET)
      .upload(path, photo, { contentType: photo.type, upsert: false });
    if (uploadError) {
      await removePhotos(photoUrls);
      return { error: "写真のアップロードに失敗しました。しばらくしてからもう一度お試しください。" };
    }
    photoUrls.push(supabaseAdmin.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl);
  }

  const { data: created, error } = await supabaseAdmin
    .from("posts")
    .insert({ user_id: userId, title, body, category, ...(photoUrls.length > 0 ? { photo_urls: photoUrls } : {}) })
    .select("id")
    .single();

  if (error || !created) {
    await removePhotos(photoUrls);
    return { error: "投稿に失敗しました。" };
  }

  revalidatePath("/board");
  redirect(`/board/${created.id}`);
}

export async function deletePost(postId: string) {
  const session = await auth();
  if (!session?.user) return;
  if (!UUID_RE.test(postId)) return;

  const { data: post } = await supabaseAdmin.from("posts").select("user_id").eq("id", postId).maybeSingle();
  if (!post) return;

  const canDelete = post.user_id === session.user.id || (await getIsAdmin());
  if (!canDelete) return;

  // 댓글·투표는 DB가 함께 지우고, 사진·번역 캐시·신고 기록은 공통 함수가 정리한다(관리자 신고 화면과 같은 처리).
  if (!(await deletePostCascade(postId, forgetTranslations))) return;
  revalidatePath("/board");
  redirect("/board");
}

// いいね(1)/いまいち(-1). 같은 버튼을 다시 누르면 취소. 한 사람이 한 글에 한 표(DB 기본키가 보장).
export async function votePost(postId: string, pressed: number) {
  const session = await auth();
  if (!session?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent(`/board/${postId}`)}`);
  if (!UUID_RE.test(postId) || !isVoteValue(pressed)) return;
  const userId = session.user.id;

  const current = await fetchMyVote(userId, postId);
  const next = nextVote(current, pressed);
  if (next === null) {
    await supabaseAdmin.from("post_votes").delete().eq("post_id", postId).eq("user_id", userId);
  } else {
    await supabaseAdmin.from("post_votes").upsert({ post_id: postId, user_id: userId, value: next }, { onConflict: "post_id,user_id" });
  }
  revalidatePath(`/board/${postId}`);
  revalidatePath("/board");
}

export type CommentFormState = { error?: string; ok?: number };

export async function addComment(postId: string, _prev: CommentFormState, formData: FormData): Promise<CommentFormState> {
  const session = await auth();
  if (!session?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent(`/board/${postId}`)}`);
  if (!UUID_RE.test(postId)) return { error: "投稿に失敗しました。" };
  const userId = session.user.id;

  const checked = checkComment(formData.get("body"));
  if (!checked.ok) {
    return { error: checked.error === "empty" ? "コメントを入力してください。" : "コメントは1000文字以内で入力してください。" };
  }
  if (await isRateLimited(`comment:user:${userId}`, { max: 20, windowMs: HOUR, lockMs: HOUR })) {
    return { error: "コメントの回数が多すぎます。しばらくしてからもう一度お試しください。" };
  }
  const { error } = await supabaseAdmin.from("post_comments").insert({ post_id: postId, user_id: userId, body: checked.body });
  if (error) return { error: "投稿に失敗しました。" };
  await notifyPostAuthor(postId, userId);
  revalidatePath(`/board/${postId}`);
  return { ok: Date.now() };
}

// 내 글에 댓글이 달리면 LINE으로 알려 준다(LINE으로 가입한 글쓴이만, 같은 글은 1시간에 한 번까지). 실패해도 댓글은 그대로 둔다.
async function notifyPostAuthor(postId: string, commenterId: string) {
  try {
    const { data: post } = await supabaseAdmin.from("posts").select("title, user_id").eq("id", postId).maybeSingle();
    if (!post || post.user_id === commenterId) return;
    const { data: author } = await supabaseAdmin.from("users").select("line_user_id").eq("id", post.user_id).maybeSingle();
    if (!author?.line_user_id) return;
    if (await isRateLimited(`comment-notify:${postId}`, { max: 1, windowMs: HOUR, lockMs: HOUR })) return;
    await sendLinePush(author.line_user_id, [
      textMessage(`【K-Coupon Japan】あなたの投稿にコメントがつきました

「${post.title}」
${SITE_URL}/board/${postId}`),
    ]);
  } catch {
    // 알림은 부가 기능이라 실패해도 조용히 넘어간다(LINE 쪽 오류는 line-push 가 기록한다).
  }
}

export type ReportState = { error?: string; ok?: boolean };

// 게시글·댓글 신고. 한 사람이 같은 대상을 한 번만(DB 유니크), 하루 20건까지. 자기 글은 신고할 수 없다.
export async function reportContent(
  targetType: "post" | "comment",
  targetId: string,
  _prev: ReportState,
  formData: FormData
): Promise<ReportState> {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=%2Fboard");
  const userId = session.user.id;
  if ((targetType !== "post" && targetType !== "comment") || !UUID_RE.test(targetId)) return { error: "通報できませんでした。" };
  const reason = formData.get("reason");
  if (!isReportReason(reason)) return { error: "通報の理由を選んでください。" };

  const { data: target } = await supabaseAdmin
    .from(targetType === "post" ? "posts" : "post_comments")
    .select("user_id")
    .eq("id", targetId)
    .maybeSingle();
  if (!target) return { error: "通報できませんでした。" };
  if (target.user_id === userId) return { error: "ご自身の投稿は通報できません。" };
  if (await isRateLimited(`report:user:${userId}`, { max: 20, windowMs: 24 * HOUR, lockMs: 24 * HOUR })) {
    return { error: "通報の回数が多すぎます。しばらくしてからもう一度お試しください。" };
  }
  const { error } = await supabaseAdmin.from("post_reports").insert({
    target_type: targetType,
    target_id: targetId,
    reporter_id: userId,
    reason,
    detail: cleanReportDetail(formData.get("detail")),
  });
  if (error && error.code !== "23505") return { error: "通報できませんでした。" };
  return { ok: true };
}

export async function deleteComment(commentId: string, postId: string) {
  const session = await auth();
  if (!session?.user?.id) return;
  if (!UUID_RE.test(commentId)) return;
  const { data: comment } = await supabaseAdmin.from("post_comments").select("user_id").eq("id", commentId).maybeSingle();
  if (!comment) return;
  if (comment.user_id !== session.user.id && !(await getIsAdmin())) return;
  if (!(await deleteCommentCascade(commentId, forgetTranslations))) return;
  revalidatePath(`/board/${postId}`);
}
