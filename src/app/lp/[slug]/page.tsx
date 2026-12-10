import { todayKST } from "@/lib/date";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { CATEGORIES, AREAS } from "@/lib/taxonomy";
import { getT } from "@/i18n/server";
import { translateRows } from "@/i18n/content";
import { COUPON_TEXT } from "@/i18n/content-fields";

// 광고 캠페인용 페이지라서 검색 결과에 따로 노출되지 않게 한다 (사이트맵에도 넣지 않는다).
export const metadata = { robots: { index: false, follow: true } };

type LandingPageRow = {
  slug: string;
  utm_source: string | null;
  target_category: string | null;
  target_area: string | null;
};

type CouponListItem = {
  id: string;
  title: string;
  discount_info: string | null;
  stores: { name: string; category: string; area: string } | null;
};

export default async function LandingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const t = await getT();
  const { slug } = await params;

  const { data: lp } = await supabaseAdmin
    .from("landing_pages")
    .select("slug, utm_source, target_category, target_area")
    .eq("slug", slug)
    .maybeSingle();

  if (!lp) notFound();
  const landing = lp as LandingPageRow;

  let couponQuery = supabaseAdmin
    .from("coupons")
    .select("id, title, discount_info, stores!inner(name, category, area)")
    .eq("is_active", true)
    .eq("stores.is_active", true)
    .eq("is_demo", false)
    .eq("stores.is_demo", false)
    .gte("valid_to", todayKST())
    .order("created_at", { ascending: false })
    .limit(6);

  if (landing.target_category) couponQuery = couponQuery.eq("stores.category", landing.target_category);
  if (landing.target_area) couponQuery = couponQuery.eq("stores.area", landing.target_area);

  const { data } = await couponQuery;
  const coupons = await translateRows((data ?? []) as unknown as CouponListItem[], COUPON_TEXT);

  const category = CATEGORIES.find((c) => c.value === landing.target_category);
  const area = AREAS.find((a) => a.value === landing.target_area);

  const headlineJa = [t(category?.ja), t(area?.ja)].filter(Boolean).join(" × ") || t("韓国旅行");
  // 이 조건에 맞는 공개 쿠폰이 하나도 없을 때는 "今すぐGETできます" 같은 약속을 하지 않는다.
  const hasCoupons = coupons.length > 0;

  const signupHref = landing.utm_source
    ? `/signup?utm_source=${encodeURIComponent(landing.utm_source)}`
    : "/signup";

  return (
    <main className="mx-auto max-w-3xl px-5 py-12 sm:px-6 lg:py-20">
      <p className="eyebrow text-primary">K-Coupon Japan</p>
      <h1 className="text-h1 mt-2">
        {hasCoupons ? t("{headlineJa}で使えるお得なクーポン", { headlineJa }) : t("{headlineJa}のクーポンは準備中です", { headlineJa })}
      </h1>
      <p className="mt-3 max-w-xl text-body-lg text-foreground/80">
        {hasCoupons
          ? t("無料会員登録で、今すぐクーポンをGETできます。")
          : t("提携店舗の準備ができ次第、順次公開します。公開までもうしばらくお待ちください。")}
      </p>
      <div className="mt-7">
        <Link href={signupHref} className="btn btn-primary btn-lg group">
          {hasCoupons ? t("無料でクーポンをGET") : t("無料会員登録はこちら")}
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      </div>

      <div className={coupons.length ? "mt-12 border-t border-foreground" : ""}>
        {coupons.map((coupon) => {
          const c = CATEGORIES.find((x) => x.value === coupon.stores?.category);
          const a = AREAS.find((x) => x.value === coupon.stores?.area);
          return (
            <div
              key={coupon.id}
              className="border-b border-border py-5"
            >
              <p className="text-caption text-muted">
                {t(c?.ja)}
                {a && ` / ${t(a.ja)}`}
              </p>
              <p className="font-display mt-1 text-[1.25rem] font-bold leading-snug">{coupon.title}</p>
              <p className="mt-1 text-body text-foreground/80">{coupon.discount_info}</p>
              <p className="mt-1 text-caption text-muted">{coupon.stores?.name}</p>
            </div>
          );
        })}
      </div>
    </main>
  );
}
