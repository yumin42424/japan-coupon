import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { ChevronLeft, Trash2, ThumbsUp, ThumbsDown, Award } from "lucide-react";
import { auth } from "@/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getIsAdmin } from "@/lib/admin";
import { BOARD_CATEGORIES } from "@/lib/board-categories";
import { deleteComment, deletePost, votePost } from "../actions";
import { getT } from "@/i18n/server";
import { translateRow, translateRows } from "@/i18n/content";
import { POST_TEXT } from "@/i18n/content-fields";
import { AutoTranslatedNote } from "@/components/auto-translated-note";
import { fetchComments, fetchMyReportKeys, fetchMyVote, fetchVoteCounts, reportsReady, selectPosts } from "@/lib/community";
import { isBestPost } from "@/lib/community-rules";
import { formatDateTimeKST } from "@/lib/date";
import { CommentForm } from "./comment-form";
import { ReportButton } from "./report-button";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type StoredPost = {
  id: string;
  title: string;
  body: string;
  category: string;
  created_at: string;
  user_id: string;
  photo_urls?: string[] | null;
  users: { nickname: string } | null;
};

// 탭 제목·검색 결과·공유 미리보기에 글 제목과 본문 앞부분을 쓴다(본문과 같은 번역 캐시를 쓴다).
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!UUID_RE.test(id)) return {};
  const { data } = await supabaseAdmin.from("posts").select("title, body").eq("id", id).maybeSingle();
  if (!data) return {};
  const post = await translateRow(data as { title: string; body: string }, POST_TEXT);
  return { title: post.title, description: post.body.replace(/\s+/g, " ").trim().slice(0, 120) };
}

export default async function PostDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const t = await getT();
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const session = await auth();
  const userId = session?.user?.id;

  const { data } = await selectPosts<StoredPost>("id, title, body, category, created_at, user_id, users(nickname)", (cols) =>
    supabaseAdmin.from("posts").select(cols).eq("id", id).maybeSingle()
  );
  if (!data) notFound();
  const post = await translateRow(data, POST_TEXT);
  const isAdmin = await getIsAdmin();

  const [{ ready: votesReady, counts }, myVote, { ready: commentsReady, comments: storedComments }] = await Promise.all([
    fetchVoteCounts([id]),
    userId ? fetchMyVote(userId, id) : Promise.resolve(null),
    fetchComments(id),
  ]);
  const votes = counts.get(id) ?? { up: 0, down: 0 };
  const comments = await translateRows(storedComments, ["body"]);
  // 신고(20261207 테이블이 있을 때만 버튼을 보인다). 로그인한 회원이 이미 신고한 대상은 「通報済み」로.
  const canReport = !!userId && (await reportsReady());
  const myReports = canReport ? await fetchMyReportKeys(userId!, [id, ...comments.map((c) => c.id)]) : new Set<string>();

  const category = BOARD_CATEGORIES.find((c) => c.value === post.category);
  const canDelete = userId === post.user_id || isAdmin;
  const photos = Array.isArray(post.photo_urls) ? post.photo_urls : [];
  const loginHref = `/login?callbackUrl=${encodeURIComponent(`/board/${id}`)}`;

  const voteButton = (value: 1 | -1) => {
    const active = myVote === value;
    const Icon = value === 1 ? ThumbsUp : ThumbsDown;
    const label = value === 1 ? t("いいね") : t("いまいち");
    const count = value === 1 ? votes.up : votes.down;
    const className = `flex items-center gap-1.5 rounded-full border px-4 py-2 text-caption font-bold transition ${
      active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted hover:border-primary/40 hover:text-foreground"
    }`;
    const inner = (
      <>
        <Icon className="h-4 w-4" aria-hidden="true" />
        {label} {count}
      </>
    );
    if (!userId) {
      return (
        <Link href={loginHref} className={className}>
          {inner}
        </Link>
      );
    }
    return (
      <form action={votePost.bind(null, id, value)}>
        <button type="submit" aria-pressed={active} className={className}>
          {inner}
        </button>
      </form>
    );
  };

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <Link href="/board" className="flex items-center gap-1 text-body text-muted hover:text-foreground">
        <ChevronLeft className="h-4 w-4" />
        {t("コミュニティに戻る")}
      </Link>

      <div className="mt-4 flex items-start justify-between gap-3">
        <div>
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            {votesReady && isBestPost(votes) && (
              <span className="flex items-center gap-0.5 rounded-full bg-orange-500/15 px-2 py-0.5 text-label font-bold text-orange-500">
                <Award className="h-3 w-3" />
                {t("ベスト")}
              </span>
            )}
            {category && (
              <span className="inline-block rounded-full bg-primary/10 px-2 py-0.5 text-label font-medium text-primary">
                {t(category.ja)}
              </span>
            )}
          </div>
          <h1 className="text-h1 font-display tracking-tight">{post.title}</h1>
          <p className="mt-1 text-caption text-muted">
            {post.users?.nickname}{t(" ・ ")}{new Date(post.created_at).toISOString().slice(0, 10)}
          </p>
          {canReport && userId !== post.user_id && (
            <div className="mt-1">
              <ReportButton targetType="post" targetId={id} reported={myReports.has(`post:${id}`)} />
            </div>
          )}
        </div>
        {canDelete && (
          <form action={deletePost.bind(null, post.id)}>
            <button
              type="submit"
              aria-label="delete"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border text-muted transition hover:border-primary/40 hover:text-primary"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </form>
        )}
      </div>

      <div className="mt-6 whitespace-pre-wrap rounded-2xl border border-border bg-card p-5 text-body leading-relaxed shadow-card">
        {post.body}
      </div>
      {photos.length > 0 && (
        <div className={`mt-3 grid gap-2 ${photos.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
          {photos.map((src, i) => (
            <div key={src} className="relative aspect-[4/3] overflow-hidden rounded-xl border border-border bg-background">
              <Image src={src} alt={`${post.title} (${i + 1})`} fill sizes="(min-width: 768px) 360px, 50vw" className="object-cover" />
            </div>
          ))}
        </div>
      )}
      <AutoTranslatedNote />

      {votesReady && (
        <div className="mt-5 flex items-center gap-2">
          {voteButton(1)}
          {voteButton(-1)}
        </div>
      )}

      {commentsReady && (
        <section className="mt-8">
          <h2 className="text-h3">{t("コメント（{n}）", { n: comments.length })}</h2>
          {comments.length === 0 ? (
            <p className="mt-2 text-body text-muted">{t("まだコメントはありません。")}</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2">
              {comments.map((c) => (
                <li key={c.id} className="rounded-xl border border-border bg-card px-4 py-3">
                  <div className="flex items-center justify-between gap-2 text-caption text-muted">
                    <span>
                      {c.users?.nickname}{t(" ・ ")}{formatDateTimeKST(c.created_at)}
                    </span>
                    {(userId === c.user_id || isAdmin) && (
                      <form action={deleteComment.bind(null, c.id, id)}>
                        <button type="submit" aria-label="delete" className="rounded p-1 text-muted transition hover:text-primary">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </form>
                    )}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-body">{c.body}</p>
                  {canReport && userId !== c.user_id && (
                    <div className="mt-1">
                      <ReportButton targetType="comment" targetId={c.id} reported={myReports.has(`comment:${c.id}`)} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {userId ? (
            <CommentForm postId={id} />
          ) : (
            <p className="mt-3 text-body text-muted">
              <Link href={loginHref} className="font-medium text-primary underline underline-offset-4">
                {t("ログイン")}
              </Link>
              {t("してコメントする")}
            </p>
          )}
        </section>
      )}
    </main>
  );
}
