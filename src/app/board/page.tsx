import Link from "next/link";
import { ChevronRight, PenSquare, ThumbsUp, MessageCircle, Image as ImageIcon, Award, Search } from "lucide-react";
import { sanitizeKeyword } from "@/lib/coupon-list";
import { auth } from "@/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { BOARD_CATEGORIES, isBoardCategory } from "@/lib/board-categories";
import { getT } from "@/i18n/server";
import { translateRows } from "@/i18n/content";
import { fetchCommentCounts, fetchVoteCounts, selectPosts } from "@/lib/community";
import { isBestPost, parsePostSort, sortPosts } from "@/lib/community-rules";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("韓国旅行コミュニティ"),
    description: t("旅の自慢や、韓国旅行の質問をみんなでシェアしましょう。"),
  };
}

type PostRow = {
  id: string;
  title: string;
  category: string;
  created_at: string;
  photo_urls?: string[] | null;
  users: { nickname: string } | null;
};

// 인기순은 최근 글 200개 안에서 점수로 다시 정렬해 50개를 보여 준다(글이 아주 많아지면 DB 집계로 옮긴다).
const LIST_SIZE = 50;
const POPULAR_POOL = 200;

export default async function BoardPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; sort?: string; q?: string }>;
}) {
  const t = await getT();
  const session = await auth();
  const { category: categoryParam, sort: sortParam, q: rawQuery } = await searchParams;
  // 검색어: 제목·본문(원문) 부분 일치. PostgREST 필터 문법 기호는 빼고 쓴다(lib/coupon-list.ts 와 같은 규칙).
  const query = rawQuery?.trim().slice(0, 50) || "";
  const keyword = sanitizeKeyword(query);
  const activeCategory = isBoardCategory(categoryParam) ? categoryParam : undefined;
  const sort = parsePostSort(sortParam);

  const { data } = await selectPosts<PostRow[]>("id, title, category, created_at, users(nickname)", (cols) => {
    let q = supabaseAdmin
      .from("posts")
      .select(cols)
      .order("created_at", { ascending: false })
      .limit(sort === "popular" ? POPULAR_POOL : LIST_SIZE);
    if (activeCategory) q = q.eq("category", activeCategory);
    if (keyword) q = q.or(`title.ilike.%${keyword}%,body.ilike.%${keyword}%`);
    return q;
  });
  const rows = data ?? [];
  const ids = rows.map((p) => p.id);
  const [{ ready: votesReady, counts }, commentCounts] = await Promise.all([fetchVoteCounts(ids), fetchCommentCounts(ids)]);
  const withVotes = rows.map((p) => ({ ...p, votes: counts.get(p.id) ?? { up: 0, down: 0 } }));
  const ordered = sortPosts(withVotes, sort).slice(0, LIST_SIZE);
  const posts = await translateRows(ordered, ["title"]);

  const hrefFor = (next: { category?: string; sort?: string }) => {
    const params = new URLSearchParams();
    const c = "category" in next ? next.category : activeCategory;
    const s = "sort" in next ? next.sort : sort;
    if (c) params.set("category", c);
    if (s && s !== "new") params.set("sort", s);
    if (query) params.set("q", query);
    const qs = params.toString();
    return qs ? `/board?${qs}` : "/board";
  };
  // 검색어만 빼고 카테고리·정렬은 유지
  const clearSearchHref = (() => {
    const params = new URLSearchParams();
    if (activeCategory) params.set("category", activeCategory);
    if (sort !== "new") params.set("sort", sort);
    const qs = params.toString();
    return qs ? `/board?${qs}` : "/board";
  })();
  const chip = (active: boolean) =>
    `rounded-lg px-3 py-1.5 text-caption font-medium transition ${
      active
        ? "btn-glossy border-transparent text-primary-foreground"
        : "border border-border bg-card text-muted hover:border-primary/40 hover:text-foreground"
    }`;

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-h1 font-display tracking-tight">{t("韓国旅行コミュニティ")}</h1>
        <div className="flex gap-2">
          <Link
            href={session?.user ? "/board/write?category=boast" : `/login?callbackUrl=${encodeURIComponent("/board/write?category=boast")}`}
            className="flex items-center gap-1.5 rounded-lg border border-primary/40 bg-card px-4 py-2 text-caption font-bold text-primary transition hover:bg-primary/5"
          >
            <Award className="h-4 w-4" />
            {t("旅を自慢する")}
          </Link>
          <Link
            href={session?.user ? "/board/write" : `/login?callbackUrl=${encodeURIComponent("/board/write")}`}
            className="btn-glossy flex items-center gap-1.5 rounded-lg px-4 py-2 text-caption font-bold text-primary-foreground transition hover:brightness-105"
          >
            <PenSquare className="h-4 w-4" />
            {t("投稿する")}
          </Link>
        </div>
      </div>
      <p className="mt-2 text-body text-muted">{t("旅の自慢や、韓国旅行の質問をみんなでシェアしましょう。")}</p>

      <form action="/board" method="get" role="search" className="mt-4 flex gap-2">
        {activeCategory && <input type="hidden" name="category" value={activeCategory} />}
        {sort !== "new" && <input type="hidden" name="sort" value={sort} />}
        <label className="sr-only" htmlFor="board-search">
          {t("投稿を検索")}
        </label>
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            id="board-search"
            type="search"
            name="q"
            defaultValue={query}
            maxLength={50}
            placeholder={t("投稿を検索")}
            className="w-full rounded-lg border border-border bg-card py-2 pl-9 pr-3 text-body outline-none focus:border-primary"
          />
        </div>
        <button type="submit" className="rounded-lg border border-border bg-card px-4 py-2 text-body font-bold transition hover:border-primary/40">
          {t("検索")}
        </button>
      </form>
      {query && (
        <p className="mt-2 text-caption text-muted">
          {t("「{q}」の検索結果：{n}件", { q: query, n: posts.length })}{" "}
          <Link href={clearSearchHref} className="underline underline-offset-4">
            {t("検索をやめる")}
          </Link>
        </p>
      )}

      <div className="mt-5 flex flex-wrap gap-1.5">
        <Link href={hrefFor({ category: undefined })} className={chip(!activeCategory)}>
          {t("すべて")}
        </Link>
        {BOARD_CATEGORIES.map((c) => (
          <Link key={c.value} href={hrefFor({ category: c.value })} className={chip(activeCategory === c.value)}>
            {t(c.ja)}
          </Link>
        ))}
      </div>

      {votesReady && (
        <div className="mt-3 flex items-center gap-1.5 text-caption">
          <span className="text-muted">{t("並び替え")}</span>
          <Link href={hrefFor({ sort: "new" })} className={chip(sort === "new")}>
            {t("新着順")}
          </Link>
          <Link href={hrefFor({ sort: "popular" })} className={chip(sort === "popular")}>
            {t("人気順")}
          </Link>
        </div>
      )}

      {posts.length === 0 && (
        <p className="mt-6 border-y border-border py-8 text-body text-muted">
          {query ? t("該当する投稿がありません。") : t("まだ投稿がありません。韓国旅行で気になることを、最初に質問してみませんか。")}
        </p>
      )}
      <ul className="mt-6 flex flex-col gap-2">
        {posts.map((post) => {
          const category = BOARD_CATEGORIES.find((c) => c.value === post.category);
          const comments = commentCounts.get(post.id) ?? 0;
          const photos = Array.isArray(post.photo_urls) ? post.photo_urls.length : 0;
          return (
            <li key={post.id}>
              <Link
                href={`/board/${post.id}`}
                className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-card transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-elevated"
              >
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5">
                    {votesReady && isBestPost(post.votes) && (
                      <span className="flex shrink-0 items-center gap-0.5 rounded-full bg-orange-500/15 px-2 py-0.5 text-label font-bold text-orange-500">
                        <Award className="h-3 w-3" />
                        {t("ベスト")}
                      </span>
                    )}
                    {category && (
                      <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-label font-medium text-primary">
                        {t(category.ja)}
                      </span>
                    )}
                    <span className="truncate text-h3">{post.title}</span>
                  </span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-caption text-muted">
                    <span>
                      {post.users?.nickname}{t(" ・ ")}{new Date(post.created_at).toISOString().slice(0, 10)}
                    </span>
                    {votesReady && (
                      <span className="flex items-center gap-0.5">
                        <ThumbsUp className="h-3 w-3" aria-hidden="true" />
                        {post.votes.up}
                      </span>
                    )}
                    {comments > 0 && (
                      <span className="flex items-center gap-0.5">
                        <MessageCircle className="h-3 w-3" aria-hidden="true" />
                        {comments}
                      </span>
                    )}
                    {photos > 0 && (
                      <span className="flex items-center gap-0.5">
                        <ImageIcon className="h-3 w-3" aria-hidden="true" />
                        {photos}
                      </span>
                    )}
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-muted" />
              </Link>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
