import { todayKST } from "@/lib/date";
import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import Image from "next/image";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { AREAS, CATEGORIES, latinLabel, type AreaValue } from "@/lib/taxonomy";
import { AREA_IMAGES } from "@/lib/taxonomy-images";
import { PageHeader } from "@/components/page-header";
import { CouponCard } from "@/components/coupon-card";
import { EmptyState } from "@/components/empty-state";
import { getT } from "@/i18n/server";
import { translateRows } from "@/i18n/content";
import { COUPON_TEXT } from "@/i18n/content-fields";

type CouponRow = {
  id: string;
  title: string;
  member_only: boolean;
  created_at: string;
  stores: {
    id: string;
    name: string;
    category: string;
    line_available: boolean;
    popular_with_japanese: boolean;
  };
};

export function generateStaticParams() {
  return AREAS.map((a) => ({ area: a.value }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ area: string }>;
}): Promise<Metadata> {
  const { area: areaParam } = await params;
  const area = AREAS.find((a) => a.value === areaParam);
  if (!area) return {};

  const t = await getT();
  return {
    title: t("{area} 日本人におすすめの韓国旅行スポット", { area: t(area.ja) }),
    description: t("{area}エリアの日本語対応・日本人に人気の飲食店/美容室/カフェなどを、口コミ評価順に掲載していきます。クーポンは提携店舗の準備ができ次第、順次公開します。", { area: t(area.ja) }),
  };
}

export default async function AreaPage({
  params,
}: {
  params: Promise<{ area: string }>;
}) {
  const t = await getT();
  const { area: areaParam } = await params;
  const area = AREAS.find((a) => a.value === areaParam) as { value: AreaValue; ja: string; ko: string; en: string } | undefined;
  if (!area) notFound();

  const { data: couponRows } = await supabaseAdmin
    .from("coupons")
    .select(
      "id, title, member_only, created_at, stores!inner(id, name, category, line_available, popular_with_japanese)"
    )
    .eq("stores.area", area.value)
    .eq("is_active", true)
    .eq("stores.is_active", true)
    .eq("is_demo", false)
    .eq("stores.is_demo", false)
    .gte("valid_to", todayKST())
    .order("created_at", { ascending: false });

  const coupons = await translateRows((couponRows ?? []) as unknown as CouponRow[], COUPON_TEXT);

  // 매장당 대표 쿠폰 하나만 남긴다 (가장 최근 등록된 것) — 지역 페이지는 매장 단위로 보여준다.
  const storeMap = new Map<
    string,
    { store: CouponRow["stores"]; couponId: string; couponTitle: string }
  >();
  for (const coupon of coupons) {
    if (!storeMap.has(coupon.stores.id)) {
      storeMap.set(coupon.stores.id, {
        store: coupon.stores,
        couponId: coupon.id,
        couponTitle: coupon.title,
      });
    }
  }
  const storeIds = [...storeMap.keys()];

  const ratingByStore = new Map<string, { avg: number; count: number }>();
  if (storeIds.length > 0) {
    const { data: reviewRows } = await supabaseAdmin
      .from("reviews")
      .select("store_id, rating")
      .in("store_id", storeIds);
    const grouped = new Map<string, number[]>();
    for (const r of reviewRows ?? []) {
      const list = grouped.get(r.store_id) ?? [];
      list.push(r.rating);
      grouped.set(r.store_id, list);
    }
    for (const [storeId, ratings] of grouped) {
      ratingByStore.set(storeId, {
        avg: ratings.reduce((a, b) => a + b, 0) / ratings.length,
        count: ratings.length,
      });
    }
  }

  const entries = [...storeMap.values()].sort((a, b) => {
    const ra = ratingByStore.get(a.store.id)?.avg ?? -1;
    const rb = ratingByStore.get(b.store.id)?.avg ?? -1;
    if (ra !== rb) return rb - ra;
    if (a.store.popular_with_japanese !== b.store.popular_with_japanese) {
      return a.store.popular_with_japanese ? -1 : 1;
    }
    return a.store.name.localeCompare(b.store.name);
  });

  const areaName = t(area.ja);
  const areaImage = AREA_IMAGES[area.value];

  return (
    <main>
      <PageHeader
        eyebrow={latinLabel(areaName, area.en) ?? "Area"}
        title={t("{area} 日本人におすすめ", { area: areaName })}
        back={{ href: "/coupons", label: t("エリアから探す") }}
        lead={
          entries.length > 0
            ? t("口コミ評価が高い順に表示しています。{length}件の掲載店舗があります。", { length: entries.length })
            : t("このエリアの掲載店舗は準備中です。")
        }
      />

      {/* エリア写真（ある地域だけ）。実店舗ではなく街のイメージ */}
      {areaImage && (
        <div className="relative mx-auto aspect-[3/1] w-full max-w-6xl overflow-hidden bg-background-alt lg:mt-8 lg:aspect-[4/1] lg:w-[calc(100%-3rem)]">
          <Image src={areaImage} alt="" fill priority sizes="(min-width: 1152px) 1104px, 100vw" className="object-cover" />
        </div>
      )}

      <div className="mx-auto max-w-6xl px-5 py-6 sm:px-6 lg:py-8">
        {/* このエリア × カテゴリで絞り込む */}
        <div
          className="-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&>*]:shrink-0"
          role="group"
          aria-label={t("カテゴリ")}
        >
          {CATEGORIES.map((c) => (
            <Link key={c.value} href={`/coupons?category=${c.value}&area=${area.value}`} className="chip">
              {t(c.ja)}
            </Link>
          ))}
        </div>

        <div className="mt-7">
          {entries.length ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-6">
              {entries.map(({ store, couponId, couponTitle }) => (
                <CouponCard
                  key={store.id}
                  href={`/coupons/${couponId}`}
                  category={store.category as (typeof CATEGORIES)[number]["value"]}
                  storeName={store.name}
                  benefit={couponTitle}
                  popularWithJapanese={store.popular_with_japanese}
                  rating={ratingByStore.get(store.id)}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              message={t("このエリアのクーポンは準備中です。")}
              ctaLabel={t("他のエリア・カテゴリを見る")}
              ctaHref="/coupons"
            />
          )}
        </div>
      </div>
    </main>
  );
}
