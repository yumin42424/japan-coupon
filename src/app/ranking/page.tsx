import { todayKST } from "@/lib/date";
import type { Metadata } from "next";

import { supabaseAdmin } from "@/lib/supabase-admin";
import { fetchAllRows } from "@/lib/fetch-all";
import { CATEGORIES, AREAS } from "@/lib/taxonomy";
import { CouponCard } from "@/components/coupon-card";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { getT } from "@/i18n/server";
import { translateRows } from "@/i18n/content";
import { COUPON_TEXT } from "@/i18n/content-fields";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("おすすめクーポン"),
    description: t("GET数の多い人気クーポンをランキング形式でご紹介します。"),
  };
}

type CouponRow = {
  id: string;
  title: string;
  discount_info: string | null;
  valid_to: string;
  stores: {
    id: string;
    name: string;
    category: string;
    area: string;
  } | null;
};

export default async function RankingPage() {
  const t = await getT();
  const today = todayKST();

  const couponsRes = await supabaseAdmin
    .from("coupons")
    .select("id, title, discount_info, valid_to, stores!inner(id, name, category, area)")
    .eq("is_active", true)
    .eq("stores.is_active", true)
    .eq("is_demo", false)
    .eq("stores.is_demo", false)
    .gte("valid_to", today);
  const storedCoupons = (couponsRes.data ?? []) as unknown as CouponRow[];
  const couponIds = storedCoupons.map((c) => c.id);

  // 지금 공개 중인 쿠폰의 GET·조회 기록만, 1,000행 제한에 걸리지 않게 끝까지 나눠 읽는다.
  // 쿠폰 ID를 주소(URL)에 넣어 거르므로, 쿠폰이 많아져도 주소 길이 제한에 걸리지 않게 100개씩 나눠 읽는다.
  const idChunks: string[][] = [];
  for (let i = 0; i < couponIds.length; i += 100) idChunks.push(couponIds.slice(i, i + 100));
  const eventRows = (
    await Promise.all(
      idChunks.map((ids) =>
        fetchAllRows("ranking events", (from, to) =>
          supabaseAdmin
            .from("coupon_events")
            .select("coupon_id, event_type")
            .in("event_type", ["issue", "view"])
            .in("coupon_id", ids)
            .order("id")
            .range(from, to)
        )
      )
    )
  ).flat();

  const coupons = await translateRows(storedCoupons, COUPON_TEXT);
  const counts = new Map<string, { issue: number; view: number }>();
  for (const e of eventRows as { coupon_id: string; event_type: "issue" | "view" }[]) {
    const entry = counts.get(e.coupon_id) ?? { issue: 0, view: 0 };
    entry[e.event_type]++;
    counts.set(e.coupon_id, entry);
  }

  // 실제 GET·조회가 한 번도 없는 쿠폰은 "人気"로 보이지 않게 뺀다. 점수가 같으면 마감이 가까운 순, 그다음 ID 순으로 항상 같은 순서를 낸다.
  const ranked = coupons
    .map((c) => ({ coupon: c, ...(counts.get(c.id) ?? { issue: 0, view: 0 }) }))
    .filter((r) => r.issue + r.view > 0)
    .sort(
      (a, b) =>
        b.issue - a.issue ||
        b.view - a.view ||
        a.coupon.valid_to.localeCompare(b.coupon.valid_to) ||
        a.coupon.id.localeCompare(b.coupon.id)
    )
    .slice(0, 10);

  return (
    <main>
      <PageHeader
        eyebrow="Ranking"
        title={t("おすすめクーポン")}
        lead={t("GET数・閲覧数をもとに、人気のクーポンをピックアップしました。")}
      />
      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-6 lg:py-12">
        {ranked.length === 0 ? (
          <EmptyState
            message={t("クーポンの公開後、GET数・閲覧数をもとにここに表示します。")}
            ctaLabel={t("クーポンを探す")}
            ctaHref="/coupons"
          />
        ) : (
          <ol className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-4 lg:gap-x-6 lg:gap-y-10">
            {ranked.map(({ coupon }, i) => {
              if (!coupon.stores) return null;
              return (
                <li key={coupon.id} className="flex flex-col">
                  {/* 순위 — 카드 위에 선과 숫자만 */}
                  <p className="num mb-2 border-t border-foreground pt-1.5 text-[1.25rem] leading-none text-foreground">{i + 1}</p>
                  <CouponCard
                    href={`/coupons/${coupon.id}`}
                    category={coupon.stores.category as (typeof CATEGORIES)[number]["value"]}
                    area={coupon.stores.area as (typeof AREAS)[number]["value"]}
                    storeName={coupon.stores.name}
                    benefit={coupon.title}
                    className="flex-1"
                  />
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </main>
  );
}
