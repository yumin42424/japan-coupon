import Link from "next/link";
import { redirect } from "next/navigation";
import { PenSquare, ThumbsUp, MessageCircle, Image as ImageIcon, Search } from "lucide-react";
import { firstParam, sanitizeKeyword } from "@/lib/coupon-list";
import { dateKST } from "@/lib/date";
import { PageHeader } from "@/components/page-header";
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
  searchParams: Promise<{ category?: string | string[]; sort?: string | string[]; q?: string | string[]; page?: string | string[] }>;
}) {
  const t = await getT();
  const session = await auth();
  // 같은 이름이 두 번 오면(?q=a&q=b) 배열로 들어온다 — 첫 값만 쓴다.
  const raw = await searchParams;
  const categoryParam = firstParam(raw.category);
  const sortParam = firstParam(raw.sort);
  const rawQuery = firstParam(raw.q);
  // 검색어: 제목·본문(원문) 부분 일치. PostgREST 필터 문법 기호는 빼고 쓴다(lib/coupon-list.ts 와 같은 규칙).
  const query = rawQuery?.trim().slice(0, 50) || "";
  const keyword = sanitizeKeyword(query);
  const activeCategory = isBoardCategory(categoryParam) ? categoryParam : undefined;
  const sort = parsePostSort(sortParam);
  // 새 글 순서일 때만 쪽을 넘긴다(전에는 최근 50개보다 오래된 글에 갈 방법이 없었다). 인기순은 최근 글 안에서의 순위라 한 쪽만 보여 준다.
  const pageNumber = Number(firstParam(raw.page));
  const page = sort === "new" && Number.isInteger(pageNumber) && pageNumber >= 1 ? Math.min(pageNumber, 200) : 1;
  const from = (page - 1) * LIST_SIZE;

  const { data } = await selectPosts<PostRow[]>("id, title, category, created_at, users(nickname)", (cols) => {
    let q = supabaseAdmin
      .from("posts")
      .select(cols)
      .order("created_at", { ascending: false });
    // 새 글 순서는 다음 쪽이 있는지 알려고 한 개 더 읽는다.
    q = sort === "popular" ? q.limit(POPULAR_POOL) : q.range(from, from + LIST_SIZE);
    if (activeCategory) q = q.eq("category", activeCategory);
    if (keyword) q = q.or(`title.ilike.%${keyword}%,body.ilike.%${keyword}%`);
    return q;
  });
  const fetched = data ?? [];
  // 없는 뒤쪽(글이 줄어든 뒤의 옛 주소, 손으로 고친 page=999)은 첫 쪽으로 보낸다.
  if (page > 1 && fetched.length === 0) redirect("/board");
  const hasNext = sort === "new" && fetched.length > LIST_SIZE;
  const rows = sort === "new" ? fetched.slice(0, LIST_SIZE) : fetched;
  const ids = rows.map((p) => p.id);
  const [{ ready: votesReady, counts }, commentCounts] = await Promise.all([fetchVoteCounts(ids), fetchCommentCounts(ids)]);
  const withVotes = rows.map((p) => ({ ...p, votes: counts.get(p.id) ?? { up: 0, down: 0 } }));
  const ordered = sortPosts(withVotes, sort).slice(0, LIST_SIZE);
  const posts = await translateRows(ordered, ["title"]);

  const hrefFor = (next: { category?: string; sort?: string; page?: number }) => {
    const params = new URLSearchParams();
    const c = "category" in next ? next.category : activeCategory;
    const s = "sort" in next ? next.sort : sort;
    if (c) params.set("category", c);
    if (s && s !== "new") params.set("sort", s);
    // 분류·정렬을 바꾸면 첫 쪽부터. 쪽 넘김 링크만 page 를 넘긴다.
    if (next.page && next.page > 1) params.set("page", String(next.page));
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
  const chipRow =
    "-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 [&>*]:shrink-0";

  return (
    <main>
      <PageHeader
        width="text"
        eyebrow="Community"
        title={t("韓国旅行コミュニティ")}
        lead={t("旅の自慢や、韓国旅行の質問をみんなでシェアしましょう。")}
      >
        <div className="mt-5 flex flex-wrap gap-2">
          <Link
            href={session?.user ? "/board/write" : `/login?callbackUrl=${encodeURIComponent("/board/write")}`}
            className="btn btn-primary btn-sm"
          >
            <PenSquare className="h-4 w-4" aria-hidden="true" />
            {t("投稿する")}
          </Link>
          <Link
            href={session?.user ? "/board/write?category=boast" : `/login?callbackUrl=${encodeURIComponent("/board/write?category=boast")}`}
            className="btn btn-outline btn-sm"
          >
            {t("旅を自慢する")}
          </Link>
        </div>
      </PageHeader>

      <div className="mx-auto max-w-3xl px-5 py-6 sm:px-6 lg:py-8">
        <form action="/board" method="get" role="search" className="flex border border-foreground bg-card">
          {activeCategory && <input type="hidden" name="category" value={activeCategory} />}
          {sort !== "new" && <input type="hidden" name="sort" value={sort} />}
          <label className="sr-only" htmlFor="board-search">
            {t("投稿を検索")}
          </label>
          <Search className="ml-3.5 h-4 w-4 shrink-0 self-center text-muted" aria-hidden="true" />
          <input
            id="board-search"
            type="search"
            name="q"
            defaultValue={query}
            maxLength={50}
            placeholder={t("投稿を検索")}
            className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-[1rem] outline-none placeholder:text-[#8a8377]"
          />
          <button type="submit" className="btn btn-ink shrink-0 rounded-none border-0 px-5">
            {t("検索")}
          </button>
        </form>
        {query && (
          <p className="mt-2 text-caption text-muted">
            {t("「{q}」の検索結果：{n}件", { q: query, n: posts.length })}{" "}
            <Link href={clearSearchHref} className="font-bold text-foreground underline underline-offset-4">
              {t("検索をやめる")}
            </Link>
          </p>
        )}

        <div className={`mt-4 ${chipRow}`} role="group" aria-label={t("カテゴリ")}>
          <Link href={hrefFor({ category: undefined })} className="chip" aria-current={!activeCategory ? "true" : undefined}>
            {t("すべて")}
          </Link>
          {BOARD_CATEGORIES.map((c) => (
            <Link
              key={c.value}
              href={hrefFor({ category: c.value })}
              className="chip"
              aria-current={activeCategory === c.value ? "true" : undefined}
            >
              {t(c.ja)}
            </Link>
          ))}
        </div>

        {votesReady && (
          <div className="mt-3 flex items-center gap-1.5" role="group" aria-label={t("並び替え")}>
            <span className="mr-1 text-label font-bold text-muted">{t("並び替え")}</span>
            <Link href={hrefFor({ sort: "new" })} className="chip" aria-current={sort === "new" ? "true" : undefined}>
              {t("新着順")}
            </Link>
            <Link href={hrefFor({ sort: "popular" })} className="chip" aria-current={sort === "popular" ? "true" : undefined}>
              {t("人気順")}
            </Link>
          </div>
        )}

        {posts.length === 0 && (
          <p className="mt-6 border-y border-border py-12 text-center text-body text-foreground/80">
            {query ? t("該当する投稿がありません。") : t("まだ投稿がありません。韓国旅行で気になることを、最初に質問してみませんか。")}
          </p>
        )}
        <ul className={posts.length ? "mt-6 border-t border-foreground" : ""}>
          {posts.map((post) => {
            const category = BOARD_CATEGORIES.find((c) => c.value === post.category);
            const comments = commentCounts.get(post.id) ?? 0;
            const photos = Array.isArray(post.photo_urls) ? post.photo_urls.length : 0;
            return (
              <li key={post.id} className="border-b border-border">
                <Link href={`/board/${post.id}`} className="group block py-4">
                  <span className="flex flex-wrap items-center gap-1.5">
                    {votesReady && isBestPost(post.votes) && <span className="tag tag-solid shrink-0">{t("ベスト")}</span>}
                    {category && <span className="tag shrink-0 text-muted">{t(category.ja)}</span>}
                  </span>
                  <span className="mt-1.5 block text-[1.0625rem] font-bold leading-snug underline-offset-4 group-hover:underline">
                    {post.title}
                  </span>
                  <span className="mt-1.5 flex flex-wrap items-center gap-x-3 text-caption text-muted">
                    <span>{post.users?.nickname}</span>
                    <span className="num font-normal">{dateKST(post.created_at)}</span>
                    {votesReady && (
                      <span className="flex items-center gap-1">
                        <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                        {post.votes.up}
                      </span>
                    )}
                    {comments > 0 && (
                      <span className="flex items-center gap-1">
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        {comments}
                      </span>
                    )}
                    {photos > 0 && (
                      <span className="flex items-center gap-1">
                        <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        {photos}
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>

        {(page > 1 || hasNext) && (
          <nav aria-label={t("ページ送り")} className="mt-8 flex items-center justify-between gap-4">
            {page > 1 ? (
              <Link href={hrefFor({ page: page - 1 })} rel="prev" className="btn btn-quiet btn-sm">
                {t("前へ")}
              </Link>
            ) : (
              <span className="btn btn-quiet btn-sm" aria-disabled="true">
                {t("前へ")}
              </span>
            )}
            <span className="num text-body text-muted">{page}</span>
            {hasNext ? (
              <Link href={hrefFor({ page: page + 1 })} rel="next" className="btn btn-quiet btn-sm">
                {t("次へ")}
              </Link>
            ) : (
              <span className="btn btn-quiet btn-sm" aria-disabled="true">
                {t("次へ")}
              </span>
            )}
          </nav>
        )}
      </div>
    </main>
  );
}
