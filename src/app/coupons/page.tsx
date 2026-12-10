import { todayKST } from "@/lib/date";
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";
import { LocateFixed, Search } from "lucide-react";
import { auth } from "@/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { ComingSoonNotice } from "@/components/coming-soon-notice";
import { CATEGORIES, AREAS, latinLabel } from "@/lib/taxonomy";
import { CategoryGrid } from "@/components/category-grid";
import { PageHeader } from "@/components/page-header";
import { SectionHeading } from "@/components/section-heading";
import { isUrgentDeadline, daysUntil } from "@/lib/urgency";
import {
  COUPON_SORTS,
  couponListHref,
  firstParam,
  pageRange,
  parseCouponListParams,
  sanitizeKeyword,
  totalPages,
  type RawCouponListParams,
} from "@/lib/coupon-list";
import { CouponCard } from "@/components/coupon-card";
import { EmptyState } from "@/components/empty-state";
import { CouponCardSkeleton } from "@/components/coupon-card-skeleton";
import { getT } from "@/i18n/server";
import { translateRows } from "@/i18n/content";
import { COUPON_TEXT } from "@/i18n/content-fields";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("クーポンを探す"),
    description:
      t("明洞・弘大・江南・聖水など韓国の人気エリア、グルメ・美容・ショッピングなどのカテゴリからクーポンを検索できます。"),
  };
}

type CouponListItem = {
  id: string;
  title: string;
  discount_info: string | null;
  valid_to: string;
  member_only: boolean;
  quantity_limit: number | null;
  stores: {
    id: string;
    name: string;
    category: string;
    area: string;
    line_available: boolean;
    popular_with_japanese: boolean;
  };
};

export default async function CouponsPage({
  searchParams,
}: {
  searchParams: Promise<RawCouponListParams>;
}) {
  const raw = await searchParams;
  const hasFilter = !!(firstParam(raw.category) || firstParam(raw.area) || firstParam(raw.q)?.trim());

  // 카테고리/지역을 아직 고르지 않았으면 먼저 큰 타일로 골라 들어가게 하고,
  // 하나라도 고른 뒤에는 실제 쿠폰 목록 화면을 보여준다.
  if (!hasFilter) {
    return <CategoryAreaHub />;
  }

  // ここだけ Suspense で囲む — segment 全体の loading.tsx にすると
  // /coupons/[id] まで同じ境界に入ってしまい、notFound() の 404 が
  // ストリーミング開始後の 200 で固定されてしまう不具合があった。
  return (
    <Suspense fallback={<FilteredCouponListFallback />}>
      <FilteredCouponList raw={raw} />
    </Suspense>
  );
}

function FilteredCouponListFallback() {
  return (
    <main>
      <div className="border-b border-border">
        <div className="mx-auto max-w-6xl px-5 pb-6 pt-7 sm:px-6 lg:pb-9 lg:pt-12">
          <div className="h-8 w-48 animate-pulse bg-border/70 motion-reduce:animate-none" />
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-6">
          {Array.from({ length: 8 }).map((_, i) => (
            <CouponCardSkeleton key={i} />
          ))}
        </div>
      </div>
    </main>
  );
}

// 검색창 — 홈 히어로와 같은 모양(먹색 테두리 + 홍색 검색 버튼)
function SearchBox({
  label,
  placeholder,
  submitLabel,
  defaultValue,
  children,
}: {
  label: string;
  placeholder: string;
  submitLabel: string;
  defaultValue?: string;
  children?: React.ReactNode;
}) {
  return (
    <form action="/coupons" role="search" className="flex w-full max-w-xl border border-foreground bg-card">
      {children}
      <label htmlFor="coupon-search" className="sr-only">
        {label}
      </label>
      <Search className="ml-4 h-5 w-5 shrink-0 self-center text-muted" aria-hidden="true" />
      <input
        id="coupon-search"
        type="search"
        name="q"
        maxLength={50}
        defaultValue={defaultValue}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent px-3 py-3 text-[1rem] text-foreground outline-none placeholder:text-[#8a8377]"
      />
      <button type="submit" className="btn btn-primary shrink-0 rounded-none border-0 px-5 sm:px-7">
        {submitLabel}
      </button>
    </form>
  );
}

async function CategoryAreaHub() {
  const t = await getT();
  // 공개된 쿠폰이 하나도 없으면(제휴 매장 확보 전) 빈 목록 대신 "準備中" 안내를 먼저 보여준다.
  const [{ count: publicCouponCount }, session] = await Promise.all([
    supabaseAdmin
      .from("coupons")
      .select("id, stores!inner(id)", { count: "exact", head: true })
      .eq("is_active", true)
      .eq("is_demo", false)
      .eq("stores.is_active", true)
      .eq("stores.is_demo", false)
      .gte("valid_to", todayKST()),
    auth(),
  ]);

  return (
    <main>
      <PageHeader eyebrow="Coupons" title={t("クーポンを探す")} lead={t("カテゴリまたはエリアを選んでください。")}>
        <div className="mt-6">
          <SearchBox label={t("クーポンを検索")} placeholder={t("店舗名やクーポン名で検索")} submitLabel={t("検索")} />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-7 gap-y-1">
          <Link href="/nearby" className="group inline-flex items-center gap-1.5 py-1.5 text-body font-bold">
            <LocateFixed className="h-4 w-4" aria-hidden="true" />
            <span className="underline-offset-4 group-hover:underline">{t("現在地から探す")}</span>
          </Link>
          <Link href="/coupons?area=all" className="py-1.5 text-body font-bold underline-offset-4 hover:underline">
            {t("すべてのクーポンを見る")}
          </Link>
        </div>
      </PageHeader>

      {(publicCouponCount ?? 0) === 0 && (
        <section className="border-b border-border bg-background-alt px-5 py-8 sm:px-6 lg:py-12">
          <div className="mx-auto max-w-6xl">
            <ComingSoonNotice loggedIn={!!session?.user} />
          </div>
        </section>
      )}

      <section className="px-5 py-12 sm:px-6 lg:py-16">
        <div className="mx-auto max-w-6xl">
          <SectionHeading eyebrow="Category" title={t("カテゴリから探す")} />
          <div className="mt-8">
            <CategoryGrid />
          </div>
        </div>
      </section>

      <section className="border-t border-border bg-background-alt px-5 py-12 sm:px-6 lg:py-16">
        <div className="mx-auto max-w-6xl">
          <SectionHeading eyebrow="Area" title={t("エリアから探す")} />
          <ul className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
            {AREAS.map((a) => {
              const name = t(a.ja);
              const latin = latinLabel(name, a.en);
              return (
                <li key={a.value} className="border-b border-border">
                  <Link href={`/areas/${a.value}`} className="group flex items-baseline gap-2.5 py-3.5 pr-3">
                    <span className="shrink-0 whitespace-nowrap text-body font-bold underline-offset-4 group-hover:underline">{name}</span>
                    {latin && <span className="eyebrow hidden min-w-0 truncate text-muted sm:inline">{latin}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    </main>
  );
}

async function FilteredCouponList({ raw }: { raw: RawCouponListParams }) {
  const t = await getT();
  // 주소 파라미터는 허용된 값만 통과시킨다 (없는 카테고리·지역·이상한 페이지 번호는 "조건 없음"으로 취급).
  const { category, area, q: keyword, sort, page } = parseCouponListParams(raw);
  const safeKeyword = sanitizeKeyword(keyword);
  const { from, to } = pageRange(page);

  let query = supabaseAdmin
    .from("coupons")
    .select(
      "id, title, discount_info, valid_to, member_only, quantity_limit, stores!inner(id, name, category, area, line_available, popular_with_japanese)",
      { count: "exact" }
    )
    .eq("is_active", true)
    .eq("stores.is_active", true)
    .eq("is_demo", false)
    .eq("stores.is_demo", false)
    .gte("valid_to", todayKST());

  query =
    sort === "ending"
      ? query.order("valid_to", { ascending: true }).order("created_at", { ascending: false })
      : query.order("created_at", { ascending: false });

  if (category) query = query.eq("stores.category", category);
  if (area) query = query.eq("stores.area", area);

  if (keyword && !safeKeyword) {
    // 기호만 입력된 경우 — 아무것도 일치하지 않는 것으로 처리한다.
    query = query.eq("id", "00000000-0000-0000-0000-000000000000");
  } else if (safeKeyword) {
    // 매장명으로도 찾을 수 있어야 하는데, PostgREST의 OR 조건은 같은 테이블
    // 컬럼끼리만 안전하게 묶이므로 매장명 검색은 먼저 store_id 목록으로 변환한다.
    const { data: matchedStores } = await supabaseAdmin
      .from("stores")
      .select("id")
      .eq("is_active", true)
      .eq("is_demo", false)
      .ilike("name", `%${safeKeyword}%`);
    const storeIds = (matchedStores ?? []).map((s) => s.id);
    const orParts = [`title.ilike.%${safeKeyword}%`];
    if (storeIds.length > 0) orParts.push(`store_id.in.(${storeIds.join(",")})`);
    query = query.or(orParts.join(","));
  }

  const { data, count, error } = await query.range(from, to);

  const hrefFor = (next: { category?: string; area?: string; sort?: typeof sort; page?: number }) =>
    couponListHref({ category, area, q: keyword, sort, ...next });

  // 결과보다 뒤쪽의 페이지(예: 쿠폰이 줄어든 뒤의 옛 주소, 손으로 고친 page=9999)를 요청하면 PostgREST가
  // "범위 초과(PGRST103)"를 돌려준다. 이것은 장애가 아니므로 오류 화면·알림 없이 첫 페이지로 보낸다.
  if (error?.code === "PGRST103" && page > 1) redirect(hrefFor({ page: 1 }));

  // 조회에 실패했는데 "該当するクーポンがありません"라고 보여주면 거짓 안내가 된다 — 오류는 오류로 알린다.
  if (error) {
    Sentry.captureException(new Error(`coupon list query failed (${error.code ?? "no-code"})`));
    return (
      <main>
        <PageHeader eyebrow="Coupons" title={t("クーポンを探す")} />
        <div className="mx-auto max-w-6xl px-5 py-8 sm:px-6">
          <EmptyState
            message={t("クーポンを読み込めませんでした。時間をおいてもう一度お試しください。")}
            ctaLabel={t("もう一度読み込む")}
            ctaHref={hrefFor({ page })}
          />
        </div>
      </main>
    );
  }

  const total = count ?? 0;
  const pages = totalPages(total);
  // 존재하지 않는 뒤쪽 페이지(예: 쿠폰이 줄어든 뒤의 즐겨찾기 주소)는 마지막 페이지로 보낸다.
  if (page > pages) redirect(hrefFor({ page: pages }));

  const coupons = await translateRows((data ?? []) as unknown as CouponListItem[], COUPON_TEXT);

  // 수량 제한이 있는 쿠폰은 목록 카드에도 남은 수량을 보여준다 (발급 수는 발급 기록에서 센다).
  const limitedIds = coupons.filter((c) => c.quantity_limit != null).map((c) => c.id);
  const issuedCount = new Map<string, number>();
  if (limitedIds.length > 0) {
    // 행을 받아 와서 세면 1,000행 제한에 걸려 남은 수량이 실제보다 많게 보일 수 있다 — 쿠폰마다 개수만 센다(한 페이지 최대 24개).
    const counted = await Promise.all(
      limitedIds.map(async (couponId) => {
        const { count } = await supabaseAdmin
          .from("coupon_events")
          .select("id", { count: "exact", head: true })
          .eq("event_type", "issue")
          .eq("coupon_id", couponId);
        return [couponId, count ?? 0] as const;
      })
    );
    for (const [couponId, n] of counted) issuedCount.set(couponId, n);
  }

  const currentCategory = CATEGORIES.find((c) => c.value === category);
  const currentArea = AREAS.find((a) => a.value === area);
  // 칩 줄: 모바일에서는 가로로 미는 한 줄, 넓은 화면에서는 줄바꿈. 왼쪽에 줄 이름을 둔다.
  const chipRow =
    "-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 [&>*]:shrink-0";
  const rowLabel = "text-label font-bold text-muted sm:w-20 sm:shrink-0 sm:pt-2";

  const heading = keyword
    ? t("「{keyword}」の検索結果", { keyword })
    : currentCategory || currentArea
      ? `${currentCategory ? t(currentCategory.ja) : ""}${currentCategory && currentArea ? t(" ・ ") : ""}${currentArea ? t(currentArea.ja) : ""}`
      : t("すべてのクーポン");

  return (
    <main>
      <PageHeader
        eyebrow="Coupons"
        title={heading}
        back={{ href: "/coupons", label: t("カテゴリ・エリア選択に戻る") }}
        lead={total > 0 ? t("{n}件", { n: total }) : undefined}
      >
        <div className="mt-5">
          <SearchBox
            label={t("クーポンを検索")}
            placeholder={t("店舗名やクーポン名で検索")}
            submitLabel={t("検索")}
            defaultValue={keyword}
          >
            {category && <input type="hidden" name="category" value={category} />}
            {area && <input type="hidden" name="area" value={area} />}
            {sort !== "new" && <input type="hidden" name="sort" value={sort} />}
          </SearchBox>
        </div>
      </PageHeader>

      {/* 絞り込み — モバイルでは横スクロールの1行にして、絞り込みで画面が埋まりクーポンが下に押し出されないようにする */}
      <div className="border-b border-border bg-background-alt">
        <div className="mx-auto max-w-6xl space-y-3 px-5 py-4 sm:px-6 sm:py-5">
          <div className="sm:flex sm:gap-4">
            <p className={rowLabel}>{t("カテゴリ")}</p>
            <div className={`mt-1.5 sm:mt-0 ${chipRow}`} role="group" aria-label={t("カテゴリ")}>
              <Link href={hrefFor({ category: undefined, page: 1 })} className="chip" aria-current={!category ? "true" : undefined}>
                {t("すべて")}
              </Link>
              {CATEGORIES.map((c) => (
                <Link
                  key={c.value}
                  href={hrefFor({ category: c.value, page: 1 })}
                  className="chip"
                  aria-current={category === c.value ? "true" : undefined}
                >
                  {t(c.ja)}
                </Link>
              ))}
            </div>
          </div>

          <div className="sm:flex sm:gap-4">
            <p className={rowLabel}>{t("エリア")}</p>
            <div className={`mt-1.5 sm:mt-0 ${chipRow}`} role="group" aria-label={t("エリア")}>
              <Link href={hrefFor({ area: undefined, page: 1 })} className="chip" aria-current={!area ? "true" : undefined}>
                {t("全エリア")}
              </Link>
              {AREAS.map((a) => (
                <Link
                  key={a.value}
                  href={hrefFor({ area: a.value, page: 1 })}
                  className="chip"
                  aria-current={area === a.value ? "true" : undefined}
                >
                  {t(a.ja)}
                </Link>
              ))}
            </div>
          </div>

          <div className="sm:flex sm:gap-4">
            <p className={rowLabel}>{t("並び替え")}</p>
            <div className={`mt-1.5 sm:mt-0 ${chipRow}`} role="group" aria-label={t("並び替え")}>
              {COUPON_SORTS.map((s) => (
                <Link
                  key={s.value}
                  href={hrefFor({ sort: s.value, page: 1 })}
                  className="chip"
                  aria-current={sort === s.value ? "true" : undefined}
                >
                  {t(s.ja)}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-6 lg:py-12">
        {coupons.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-6">
            {coupons.map((coupon) => {
              const remaining =
                coupon.quantity_limit != null
                  ? Math.max(0, coupon.quantity_limit - (issuedCount.get(coupon.id) ?? 0))
                  : null;
              return (
                <CouponCard
                  key={coupon.id}
                  href={`/coupons/${coupon.id}`}
                  category={coupon.stores.category as (typeof CATEGORIES)[number]["value"]}
                  area={coupon.stores.area as (typeof AREAS)[number]["value"]}
                  storeName={coupon.stores.name}
                  benefit={coupon.title}
                  memberOnly={coupon.member_only}
                  popularWithJapanese={coupon.stores.popular_with_japanese}
                  urgent={isUrgentDeadline(coupon.valid_to)}
                  daysLeft={daysUntil(coupon.valid_to)}
                  stock={remaining !== null ? { remaining } : undefined}
                />
              );
            })}
          </div>
        ) : /* 絞り込みなしで0件 = まだ公開中のクーポンがない。絞り込みありで0件 = 条件に合うものがない。言い分ける */
        category || area || keyword ? (
          <EmptyState
            message={t("条件に合うクーポンがありません。")}
            ctaLabel={t("すべてのクーポンを見る")}
            ctaHref={couponListHref({})}
          />
        ) : (
          <EmptyState
            message={t("クーポンは現在準備中です。提携店舗の準備ができ次第、順次公開します。")}
            ctaLabel={t("ご利用ガイドを見る")}
            ctaHref="/guide"
          />
        )}

        {pages > 1 && (
          <nav aria-label={t("ページ送り")} className="mt-10 flex items-center justify-between gap-4 border-t border-foreground pt-4">
            {page > 1 ? (
              <Link href={hrefFor({ page: page - 1 })} rel="prev" className="btn btn-quiet btn-sm">
                {t("前へ")}
              </Link>
            ) : (
              <span className="btn btn-quiet btn-sm" aria-disabled="true">
                {t("前へ")}
              </span>
            )}
            <span className="num text-body text-muted">
              {page} / {pages}
            </span>
            {page < pages ? (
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
