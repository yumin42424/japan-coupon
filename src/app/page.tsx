import { todayKST } from "@/lib/date";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, MapPin, Search } from "lucide-react";
import { auth } from "@/auth";
import { ComingSoonNotice } from "@/components/coming-soon-notice";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { CATEGORIES, AREAS, latinLabel } from "@/lib/taxonomy";
import { AREA_IMAGES } from "@/lib/taxonomy-images";
import { FaqAccordion, type FaqItem } from "@/components/faq-accordion";
import { CouponCard } from "@/components/coupon-card";
import { SectionHeading } from "@/components/section-heading";
import { HeroImageCarousel } from "@/components/hero-image-carousel";
import { CategoryGrid } from "@/components/category-grid";
import { getT } from "@/i18n/server";
import { translateRows } from "@/i18n/content";
import { COUPON_TEXT } from "@/i18n/content-fields";

const FEATURED_AREA_VALUES = ["myeongdong", "hongdae", "gangnam", "seongsu"] as const;
// ヒーローの「人気エリア」ショートカット（ソウル中心＋釜山・済州）
const HERO_AREA_VALUES = ["myeongdong", "hongdae", "gangnam", "seongsu", "dongdaemun", "busan", "jeju"] as const;

const STEPS = [
  { title: "クーポンを探す", desc: "行きたいエリアやカテゴリから、気になるお店を探します。" },
  { title: "無料でGET", desc: "会員登録をして、使いたいクーポンを保存します。" },
  { title: "お店で見せる", desc: "韓国のお店でクーポン画面を見せると、特典を受けられます。" },
];

const FAQ_ITEMS: FaqItem[] = [
  {
    q: "K-Coupon Japanは無料ですか？",
    a: "はい。会員登録およびクーポンの利用は無料です。",
  },
  {
    q: "クーポンはどうやって使いますか？",
    a: "利用したいクーポンをGETし、対象店舗でクーポン画面をご提示ください。クーポンによって利用方法が異なる場合がありますので、詳細ページの利用条件をご確認ください。",
  },
  {
    q: "韓国に着いてからでも登録できますか？",
    a: "はい。日本からでも韓国滞在中でもご登録いただけます。",
  },
  {
    q: "他の割引と一緒に使えますか？",
    a: "クーポンによって異なります。各クーポンの利用条件をご確認ください。",
  },
  {
    q: "予約は必要ですか？",
    a: "店舗・サービスによって異なります。「予約必須」と表示されているクーポンについては、事前にご予約ください。",
  },
];

type RecommendedCoupon = {
  id: string;
  title: string;
  discount_info: string | null;
  valid_to: string;
  regular_price: number | null;
  discounted_price: number | null;
  stores: {
    name: string;
    category: string;
    area: string;
  };
};

export default async function Home() {
  const t = await getT();
  const session = await auth();

  const [{ data: couponRows }, { data: areaCouponRows }] = await Promise.all([
    supabaseAdmin
      .from("coupons")
      .select(
        "id, title, discount_info, valid_to, regular_price, discounted_price, stores!inner(name, category, area)"
      )
      .eq("is_active", true)
      .eq("stores.is_active", true)
      .eq("is_demo", false)
      .eq("stores.is_demo", false)
      .gte("valid_to", todayKST())
      .order("created_at", { ascending: false })
      .limit(6),
    supabaseAdmin
      .from("coupons")
      .select("stores!inner(area)")
      .eq("is_active", true)
      .eq("stores.is_active", true)
      .eq("is_demo", false)
      .eq("stores.is_demo", false)
      .gte("valid_to", todayKST()),
  ]);

  const recommended = await translateRows((couponRows ?? []) as unknown as RecommendedCoupon[], COUPON_TEXT);

  const areaCounts = new Map<string, number>();
  for (const row of (areaCouponRows ?? []) as unknown as { stores: { area: string } }[]) {
    const area = row.stores?.area;
    if (!area) continue;
    areaCounts.set(area, (areaCounts.get(area) ?? 0) + 1);
  }

  const totalPublicCoupons = (areaCouponRows ?? []).length;

  const heroLines = t("韓国旅行の|クーポンを、|日本語で。").split("|");

  const featuredAreas = FEATURED_AREA_VALUES.map((value) => AREAS.find((a) => a.value === value)).filter(
    (a): a is (typeof AREAS)[number] => !!a
  );
  const otherAreas = AREAS.filter((a) => !(FEATURED_AREA_VALUES as readonly string[]).includes(a.value));

  return (
    <main>
      {/* ---- Hero ---- 글자가 주인공. 사진은 글자 옆(PC)·아래(모바일)에 원본보다 작게 둔다 */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-5 sm:px-6 lg:grid lg:grid-cols-12 lg:items-stretch lg:gap-12">
          <div className="pb-9 pt-10 sm:pt-14 lg:col-span-7 lg:py-24">
            <p className="text-caption font-bold tracking-[0.08em] text-primary">{t("ソウル・釜山・済州の旅行に")}</p>
            {/* 何のサービスかが一目で伝わる見出し — 「韓国旅行」「クーポン」「日本語」の3点。
                改行位置は固定する: 見出しフォントの読み込み前後で折り返しが変わると、下の内容がずれる(CLS)。 */}
            <h1 className="text-display mt-4">
              {heroLines[0]}
              <br className="sm:hidden lg:inline xl:hidden" />
              {heroLines[1]}
              <br />
              {heroLines[2]}
            </h1>
            <p className="mt-5 max-w-md text-body-lg text-foreground/80">
              {t("韓国のお店のクーポンを日本語で探して、店頭で画面を見せるだけ。日本人旅行者のためのクーポンサイトです。")}
            </p>
            {/* 公開中のクーポンがないときは、すぐ下の「準備中」のお知らせが説明するのでここでは繰り返さない */}
            {totalPublicCoupons > 0 && (
              <p className="mt-2 max-w-md text-body text-muted">
                {t("明洞・弘大・江南・聖水など、人気エリアのグルメ・美容・ショッピングのお得なクーポンが見つかります。")}
              </p>
            )}

            {/* ヒーローの主な動作は「探す」— クーポン検索(既存の /coupons?q= をそのまま使う) */}
            <form action="/coupons" role="search" className="mt-8 flex w-full max-w-lg border border-foreground bg-card">
              <label htmlFor="hero-search" className="sr-only">
                {t("クーポンを検索")}
              </label>
              <Search className="ml-4 h-5 w-5 shrink-0 self-center text-muted" aria-hidden="true" />
              <input
                id="hero-search"
                type="search"
                name="q"
                maxLength={50}
                placeholder={t("店舗名・クーポン名で検索")}
                className="min-w-0 flex-1 bg-transparent px-3 py-3.5 text-[1rem] text-foreground outline-none placeholder:text-[#8a8377]"
              />
              <button type="submit" className="btn btn-primary shrink-0 rounded-none border-0 px-6 sm:px-7">
                {t("検索")}
              </button>
            </form>

            <div className="mt-6 flex w-full max-w-lg flex-wrap items-baseline gap-x-4 gap-y-1.5">
              <span className="text-caption font-bold text-muted">{t("人気エリア")}</span>
              {HERO_AREA_VALUES.map((value) => {
                const area = AREAS.find((a) => a.value === value);
                if (!area) return null;
                return (
                  <Link
                    key={value}
                    href={`/areas/${value}`}
                    className="py-1 text-body font-medium text-foreground underline decoration-border decoration-1 underline-offset-[6px] transition-colors hover:decoration-foreground"
                  >
                    {t(area.ja)}
                  </Link>
                );
              })}
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-x-7 gap-y-1">
              <Link href="/nearby" className="group inline-flex items-center gap-1.5 py-1.5 text-body font-bold text-foreground">
                <MapPin className="h-4 w-4" aria-hidden="true" />
                <span className="underline-offset-4 group-hover:underline">{t("現在地から探す")}</span>
              </Link>
              <Link href="/coupons" className="group inline-flex items-center gap-1 py-1.5 text-body font-bold text-foreground">
                <span className="underline-offset-4 group-hover:underline">{t("カテゴリから探す")}</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            </div>

            {!session?.user && <p className="mt-4 text-caption text-muted">{t("会員登録・ご利用は無料です")}</p>}
          </div>

          {/* PC: 지역 사진이 순서대로 바뀐다. 사진 아래 줄에 지역명과 넘김 버튼 */}
          <div className="hidden lg:col-span-5 lg:block lg:py-10">
            <div className="h-full min-h-[30rem]">
              <HeroImageCarousel
                images={featuredAreas.flatMap((a) => {
                  const src = AREA_IMAGES[a.value];
                  const label = t(a.ja);
                  return src ? [{ src, label, sub: latinLabel(label, a.en) }] : [];
                })}
              />
            </div>
          </div>
        </div>

        {/* 모바일·태블릿: 글자 아래에 사진 한 장 (화면 폭에 맞춰도 원본 해상도 안쪽) */}
        <figure className="lg:hidden">
          <div className="relative aspect-[3/2] w-full bg-background-alt sm:aspect-[2/1]">
            <Image src={AREA_IMAGES.myeongdong ?? ""} alt="" fill priority sizes="100vw" className="object-cover" />
          </div>
          <figcaption className="flex items-baseline gap-3 px-5 py-2.5 sm:px-6">
            <span className="font-display text-[1.0625rem] font-bold">{t("明洞")}</span>
            {latinLabel(t("明洞"), "Myeongdong") && <span className="eyebrow text-muted">Myeongdong</span>}
          </figcaption>
        </figure>
      </section>

      {/* ---- 準備中のお知らせ (公開クーポンが0件のときだけ) ---- */}
      {totalPublicCoupons === 0 && (
        <section className="border-b border-border bg-background-alt px-5 py-10 sm:px-6 lg:py-14">
          <div className="mx-auto max-w-6xl">
            <ComingSoonNotice loggedIn={!!session?.user} />
          </div>
        </section>
      )}

      {/* ---- 人気エリアから探す ---- */}
      <section className="px-5 py-14 sm:px-6 lg:py-20">
        <div className="mx-auto max-w-6xl">
          <SectionHeading
            eyebrow="Area"
            title={t("人気エリアから探す")}
            action={
              <Link href="/coupons" className="text-caption font-bold text-foreground underline underline-offset-4">
                {t("すべてのエリア")}
              </Link>
            }
          />
          <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4 lg:gap-x-6">
            {featuredAreas.map((area) => {
              const count = areaCounts.get(area.value) ?? 0;
              const image = AREA_IMAGES[area.value];
              const name = t(area.ja);
              const latin = latinLabel(name, area.en);
              return (
                <li key={area.value}>
                  <Link href={`/areas/${area.value}`} className="group block">
                    <div className="relative aspect-[4/5] w-full overflow-hidden bg-background-alt">
                      {image && (
                        <Image
                          src={image}
                          alt=""
                          fill
                          sizes="(min-width: 1024px) 260px, 45vw"
                          className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:group-hover:scale-100"
                        />
                      )}
                    </div>
                    <div className="mt-3 flex items-baseline justify-between gap-2 border-t border-foreground pt-2.5">
                      <span className="font-display text-[1.25rem] font-bold leading-tight underline-offset-4 group-hover:underline">
                        {name}
                      </span>
                      {latin && <span className="eyebrow hidden text-muted sm:inline">{latin}</span>}
                    </div>
                    {count > 0 && <p className="mt-1 text-caption text-muted">{t("{n}件のクーポン", { n: count })}</p>}
                  </Link>
                </li>
              );
            })}
          </ul>

          {/* 사진이 없는 나머지 지역은 한 줄짜리 선 목록으로 — 홈에서 모든 지역으로 갈 수 있게 한다 */}
          <ul className="mt-10 grid grid-cols-2 border-t border-border sm:grid-cols-3 lg:grid-cols-5">
            {otherAreas.map((area) => {
              const name = t(area.ja);
              const latin = latinLabel(name, area.en);
              const count = areaCounts.get(area.value) ?? 0;
              return (
                <li key={area.value} className="border-b border-border">
                  <Link href={`/areas/${area.value}`} className="group flex items-baseline gap-2.5 py-3.5 pr-3">
                    <span className="shrink-0 whitespace-nowrap text-body font-bold underline-offset-4 group-hover:underline">{name}</span>
                    {latin && <span className="eyebrow hidden min-w-0 truncate text-muted sm:inline">{latin}</span>}
                    {count > 0 && <span className="num ml-auto text-caption text-muted">{count}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* ---- 新着クーポン ---- */}
      {recommended.length > 0 && (
        <section className="border-t border-border bg-background-alt px-5 py-14 sm:px-6 lg:py-20">
          <div className="mx-auto max-w-6xl">
            <SectionHeading
              eyebrow="New"
              title={t("新着クーポン")}
              action={
                <Link href="/coupons?area=all" className="text-caption font-bold text-foreground underline underline-offset-4">
                  {t("すべてのクーポンを見る")}
                </Link>
              }
            />
            <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-6">
              {recommended.map((coupon) => {
                const discountRate =
                  coupon.regular_price && coupon.discounted_price
                    ? Math.round((1 - coupon.discounted_price / coupon.regular_price) * 100)
                    : null;
                return (
                  <CouponCard
                    key={coupon.id}
                    href={`/coupons/${coupon.id}`}
                    category={coupon.stores.category as (typeof CATEGORIES)[number]["value"]}
                    area={coupon.stores.area as (typeof AREAS)[number]["value"]}
                    storeName={coupon.stores.name}
                    benefit={coupon.title}
                    discountRate={discountRate}
                  />
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ---- クーポンの使い方 ---- 먹색 띠 */}
      <section className="bg-ink px-5 py-14 text-on-ink sm:px-6 lg:py-20">
        <div className="mx-auto max-w-6xl">
          <SectionHeading
            tone="ink"
            eyebrow="How to use"
            title={t("クーポンの使い方")}
            action={
              <Link href="/guide" className="text-caption font-bold text-on-ink underline underline-offset-4">
                {t("くわしく見る")}
              </Link>
            }
          />
          <ol className="mt-2 grid sm:mt-8 sm:grid-cols-3 sm:gap-10">
            {STEPS.map((step, i) => (
              <li key={t(step.title)} className="border-b border-on-ink/20 py-6 sm:border-b-0 sm:border-t sm:border-on-ink/40 sm:py-5">
                <p className="eyebrow text-on-ink-muted">Step {i + 1}</p>
                <p className="font-display mt-2 text-[1.25rem] font-bold leading-snug">{t(step.title)}</p>
                <p className="mt-2 text-body text-on-ink-muted">{t(step.desc)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ---- カテゴリから探す ---- */}
      <section className="px-5 py-14 sm:px-6 lg:py-20">
        <div className="mx-auto max-w-6xl">
          <SectionHeading eyebrow="Category" title={t("カテゴリから探す")} />
          <div className="mt-8">
            <CategoryGrid />
          </div>
        </div>
      </section>

      {/* ---- 中間CTA (公開中のクーポンがあるときだけ。ないときは上の準備中のお知らせに任せ、同じ文言を繰り返さない) ---- */}
      {totalPublicCoupons > 0 && (
        <section className="border-y border-foreground bg-background-alt px-5 py-14 sm:px-6 lg:py-16">
          <div className="mx-auto max-w-6xl lg:flex lg:items-end lg:justify-between lg:gap-10">
            <div>
              <h2 className="text-h1">
                {t("韓国旅行の前に")}
                <br />
                {t("お得なクーポンをチェック。")}
              </h2>
              <p className="mt-3 text-body text-foreground/80">
                {t("旅行前に保存しておけば、")}
                {t("韓国に着いてからすぐ使えます。")}
              </p>
            </div>
            <Link href="/coupons" className="btn btn-primary btn-lg mt-6 shrink-0 lg:mt-0">
              {t("クーポンを探す")}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      )}

      {/* ---- FAQ ---- */}
      <section id="faq" className="border-t border-border px-5 py-14 sm:px-6 lg:py-20">
        <div className="mx-auto max-w-6xl lg:grid lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-4">
            <p className="eyebrow text-primary">FAQ</p>
            <h2 className="text-h2 mt-1.5">{t("よくある質問")}</h2>
            <p className="mt-3 text-body text-muted">
              {t("ここにない内容は、")}
              <Link href="/support" className="font-bold text-foreground underline underline-offset-4">
                {t("お問い合わせ")}
              </Link>
              {t("からご連絡ください。")}
            </p>
          </div>
          <div className="mt-7 lg:col-span-8 lg:mt-0">
            <FaqAccordion items={FAQ_ITEMS.map((item) => ({ q: t(item.q), a: t(item.a) }))} />
          </div>
        </div>
      </section>
    </main>
  );
}
