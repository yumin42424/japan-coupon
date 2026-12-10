import { todayKST, dateKST, isBeforeStart } from "@/lib/date";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { Heart, CheckCircle2, MapPin, Star, Trash2 } from "lucide-react";
import { auth } from "@/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getIsAdmin } from "@/lib/admin";
import { CATEGORIES, AREAS } from "@/lib/taxonomy";
import { CATEGORY_IMAGES } from "@/lib/taxonomy-images";
import { daysUntil, isUrgentDeadline } from "@/lib/urgency";
import { isOpenNow } from "@/lib/business-hours";
import { getKrwToJpyRate, formatJpy } from "@/lib/exchange-rate";
import { computeReissueKey } from "@/lib/reissue";
import { storeMapUrl } from "@/lib/map-link";
import { issueCoupon, toggleFavorite, deleteReview } from "./actions";
import { SubmitButton } from "@/components/submit-button";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { ReviewForm } from "./review-form";
import { ViewTracker } from "./view-tracker";
import { QrFullscreenButton } from "@/components/coupon-qr";
import { ShareButton } from "@/components/share-button";
import { getT } from "@/i18n/server";
import { translateRow, translateRows } from "@/i18n/content";
import { COUPON_DETAIL_TEXT, COUPON_TEXT, REVIEW_TEXT } from "@/i18n/content-fields";
import { AutoTranslatedNote } from "@/components/auto-translated-note";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://japan-coupon-five.vercel.app";

type CouponDetail = {
  id: string;
  title: string;
  discount_info: string | null;
  valid_from: string;
  valid_to: string;
  member_only: boolean;
  regular_price: number | null;
  discounted_price: number | null;
  usage_condition: string | null;
  quantity_limit: number | null;
  is_active: boolean;
  is_demo: boolean;
  reusable_after_days: number | null;
  stores: {
    id: string;
    name: string;
    category: string;
    area: string;
    line_available: boolean;
    popular_with_japanese: boolean;
    address: string | null;
    latitude: number | null;
    longitude: number | null;
    business_hours: string | null;
    reservation_info: string | null;
    is_active: boolean;
    is_demo: boolean;
  };
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;

  const { data } = await supabaseAdmin
    .from("coupons")
    .select("title, discount_info, regular_price, discounted_price, is_active, is_demo, valid_to, stores(name, category, area, is_active, is_demo)")
    .eq("id", id)
    .maybeSingle();

  if (!data) return {};
  const coupon = data as unknown as Pick<
    CouponDetail,
    "title" | "discount_info" | "regular_price" | "discounted_price" | "is_active" | "valid_to"
  > & {
    is_demo: boolean;
    stores: (CouponDetail["stores"] & { is_demo: boolean }) | null;
  };

  // 비공개(demo)/비활성/만료된 쿠폰은 검색엔진에 노출되지 않게 한다 —
  // 실제 혜택인 것처럼 보이는 SEO 타이틀/설명이 만들어지는 걸 막는다.
  const today = todayKST();
  const isPubliclyVisible =
    coupon.is_active && !coupon.is_demo && !coupon.stores?.is_demo && coupon.stores?.is_active && coupon.valid_to >= today;
  if (!isPubliclyVisible) {
    return { robots: { index: false, follow: false } };
  }
  const translated = await translateRow(coupon, COUPON_TEXT);
  const store = translated.stores;
  const category = store ? CATEGORIES.find((c) => c.value === store.category) : undefined;
  const area = store ? AREAS.find((a) => a.value === store.area) : undefined;
  const discountRate =
    coupon.regular_price && coupon.discounted_price
      ? Math.round((1 - coupon.discounted_price / coupon.regular_price) * 100)
      : null;

  const title = store
    ? `${store.name}｜${translated.title}${discountRate !== null ? `（${discountRate}%OFF）` : ""}`
    : translated.title;
  const t = await getT();
  const description = [store && area && category ? t("{area}・{category}の{store}", { area: t(area.ja), category: t(category.ja), store: store.name }) : null, translated.discount_info]
    .filter(Boolean)
    .join(" ");

  return {
    title,
    description: description || undefined,
    // 페이지에서 openGraph를 지정하면 루트의 기본 이미지가 사라지므로, 카테고리 사진을 공유 미리보기 이미지로 직접 지정한다.
    openGraph: {
      title,
      description: description || undefined,
      images: [{ url: store ? `/images/stock/${store.category}.jpg` : "/og.jpg" }],
    },
    twitter: { card: "summary_large_image", images: [store ? `/images/stock/${store.category}.jpg` : "/og.jpg"] },
  };
}

export default async function CouponDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ issue?: string }>;
}) {
  const t = await getT();
  const { id } = await params;
  const { issue } = await searchParams;
  // 방금 누른 GET의 결과 (actions.ts 의 flashIssueResult). 이 쿠폰의 것일 때만 쓴다.
  const flash = (await cookies()).get("issue_result")?.value;
  const issueResult = flash?.startsWith(`${id}:`) ? flash.slice(id.length + 1) : null;
  const session = await auth();
  const isAdmin = await getIsAdmin();

  const { data } = await supabaseAdmin
    .from("coupons")
    .select(
      "id, title, discount_info, valid_from, valid_to, member_only, regular_price, discounted_price, usage_condition, quantity_limit, is_active, is_demo, reusable_after_days, stores(id, name, category, area, line_available, popular_with_japanese, address, latitude, longitude, business_hours, reservation_info, is_active, is_demo)"
    )
    .eq("id", id)
    .maybeSingle();

  if (!data) notFound();
  // 지도 링크와 영업 중 판단은 번역하지 않은 원본 값을 쓴다
  const storedCoupon = data as unknown as CouponDetail;
  const coupon = await translateRow(storedCoupon, COUPON_DETAIL_TEXT);
  const store = coupon.stores;

  // 테스트(demo) 데이터는 직접 URL로도 열리면 안 된다 — 관리자만 미리보기할 수 있다.
  if ((coupon.is_demo || store.is_demo) && !isAdmin) notFound();
  // 중지(비공개)된 쿠폰·매장은 이미 GET한 회원에게만 보인다 (마이페이지 링크로 들어오는 경우).
  if ((!coupon.is_active || !store.is_active) && !isAdmin) {
    let hasIssued = false;
    if (session?.user?.id) {
      const { data: issuedAny } = await supabaseAdmin
        .from("coupon_events")
        .select("id")
        .eq("coupon_id", id)
        .eq("user_id", session.user.id)
        .eq("event_type", "issue")
        .limit(1);
      hasIssued = !!issuedAny && issuedAny.length > 0;
    }
    if (!hasIssued) notFound();
  }
  const reissueKey = computeReissueKey(coupon.reusable_after_days);

  let issuedCount = 0;
  if (coupon.quantity_limit != null) {
    const { count } = await supabaseAdmin
      .from("coupon_events")
      .select("id", { count: "exact", head: true })
      .eq("coupon_id", id)
      .eq("event_type", "issue");
    issuedCount = count ?? 0;
  }
  const remaining = coupon.quantity_limit != null ? coupon.quantity_limit - issuedCount : null;
  const isSoldOut = remaining !== null && remaining <= 0;
  const isExpired = coupon.valid_to < todayKST();
  // GET은 미리 할 수 있지만 매장에서는 시작일부터 쓸 수 있다 — 상세 화면에서도 그 사실을 알린다.
  const notStarted = isBeforeStart(coupon.valid_from, todayKST());
  const isUnavailable = !coupon.is_active || !store.is_active;
  const urgent = isUrgentDeadline(coupon.valid_to);
  const daysLeft = daysUntil(coupon.valid_to);

  let alreadyIssued = false;
  let issueId: string | null = null;
  let usedThisCycle = false;
  let isFavorited = false;
  let canReview = false;
  if (session?.user?.id) {
    const [{ data: issuedRow }, { data: favoriteRow }, { data: usedRows }, { data: usedHere }] = await Promise.all([
      supabaseAdmin
        .from("coupon_events")
        .select("id")
        .eq("coupon_id", id)
        .eq("user_id", session.user.id)
        .eq("event_type", "issue")
        .eq("reissue_key", reissueKey)
        .maybeSingle(),
      supabaseAdmin
        .from("coupon_events")
        .select("id")
        .eq("coupon_id", id)
        .eq("user_id", session.user.id)
        .eq("event_type", "favorite")
        .maybeSingle(),
      supabaseAdmin
        .from("coupon_events")
        .select("id, coupons!inner(store_id)")
        .eq("user_id", session.user.id)
        .eq("event_type", "use")
        .eq("coupons.store_id", store.id)
        .limit(1),
      // 이번 주기(reissue_key)에 이 쿠폰을 이미 썼는가 — 썼으면 QR 대신 「利用済み」
      supabaseAdmin
        .from("coupon_events")
        .select("id")
        .eq("coupon_id", id)
        .eq("user_id", session.user.id)
        .eq("event_type", "use")
        .eq("reissue_key", reissueKey)
        .limit(1),
    ]);
    alreadyIssued = !!issuedRow;
    issueId = issuedRow?.id ?? null;
    usedThisCycle = !!usedHere && usedHere.length > 0;
    isFavorited = !!favoriteRow;
    canReview = !!usedRows && usedRows.length > 0;
  }

  type ReviewRow = {
    id: string;
    rating: number;
    body: string;
    photo_url: string | null;
    created_at: string;
    user_id: string;
    users: { nickname: string } | null;
  };
  const { data: reviewRows } = await supabaseAdmin
    .from("reviews")
    .select("id, rating, body, photo_url, created_at, user_id, users(nickname)")
    .eq("store_id", store.id)
    .order("created_at", { ascending: false });
  const storedReviews = (reviewRows ?? []) as unknown as ReviewRow[];
  const reviews = await translateRows(storedReviews, REVIEW_TEXT);
  const avgRating =
    reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : null;
  const myReview = session?.user?.id
    ? storedReviews.find((r) => r.user_id === session.user!.id)
    : undefined;

  const category = CATEGORIES.find((c) => c.value === store.category);
  const area = AREAS.find((a) => a.value === store.area);
  const discountRate =
    coupon.regular_price && coupon.discounted_price
      ? Math.round((1 - coupon.discounted_price / coupon.regular_price) * 100)
      : null;
  const openNow = isOpenNow(storedCoupon.stores.business_hours);
  const mapHref = storeMapUrl(storedCoupon.stores);
  const jpyRate = await getKrwToJpyRate();
  const shareTitle = `${store.name}｜${coupon.title}`;

  // 상태별 버튼·안내. PC는 쿠폰 상자 안에, 모바일은 화면 아래 고정 띠에 같은 내용을 둔다.
  const statusLine = "border border-border bg-background-alt px-4 py-3 text-center text-body font-bold";
  const cta = alreadyIssued ? (
    <div className="flex flex-col gap-2">
      {issueResult === "done" && (
        <p role="status" className="flex items-center gap-2 text-body font-bold text-success">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          {t("クーポンをGETしました")}
        </p>
      )}
      {usedThisCycle ? (
        <p className={`${statusLine} text-success`}>{t("利用済み")}</p>
      ) : isExpired ? (
        <p className={`${statusLine} text-muted`}>{t("有効期限が終了しました")}</p>
      ) : isUnavailable ? (
        <p className={`${statusLine} text-muted`}>{t("現在ご利用いただけません")}</p>
      ) : issueId ? (
        // 매장 계산대에서 바로 보여 줄 수 있게, 마이페이지에 가지 않아도 여기서 QR을 크게 띄운다
        <QrFullscreenButton code={issueId} storeName={store.name} title={coupon.title} variant="primary" label={t("お店でQRを見せる")} />
      ) : null}
      <Link href="/mypage" className="text-center text-caption font-bold text-muted underline underline-offset-4 hover:text-foreground">
        {t("マイページで見る")}
      </Link>
    </div>
  ) : isUnavailable ? (
    <p className={`${statusLine} text-muted`}>{t("現在ご利用いただけません")}</p>
  ) : isExpired ? (
    <p className={`${statusLine} text-muted`}>{t("有効期限が終了しました")}</p>
  ) : isSoldOut ? (
    <p className={`${statusLine} text-muted`}>{t("先着順の受付は終了しました")}</p>
  ) : (
    <form action={issueCoupon.bind(null, id)}>
      {(issue === "unavailable" || issueResult === "failed") && (
        <p role="alert" className="mb-2 border border-primary px-3 py-2 text-caption text-primary">
          {t("ただいまこのクーポンを発行できません。しばらくしてからもう一度お試しください。")}
        </p>
      )}
      <SubmitButton pendingLabel={t("処理中…")} className="btn btn-primary btn-lg w-full disabled:cursor-wait">
        {t("無料でGET")}
      </SubmitButton>
    </form>
  );

  const infoRow = "grid grid-cols-[5.5rem_1fr] gap-x-4 border-b border-border py-3.5 text-body";
  const iconButton =
    "flex h-10 w-10 shrink-0 items-center justify-center border border-border bg-card text-foreground transition-colors hover:border-foreground";

  return (
    <main>
      <ViewTracker couponId={id} />

      <div className="mx-auto max-w-6xl lg:grid lg:grid-cols-12 lg:gap-x-12 lg:px-6 lg:pb-20 lg:pt-8">
        {/* ---- 写真・店舗名 ---- カード一覧と同じカテゴリ写真を使う（実店舗の写真ではない） */}
        <div className="lg:col-span-7">
          <div className="relative aspect-[3/2] w-full overflow-hidden bg-background-alt">
            {CATEGORY_IMAGES[store.category] && (
              <>
                <Image
                  src={CATEGORY_IMAGES[store.category]}
                  alt=""
                  fill
                  priority
                  sizes="(min-width: 1024px) 640px, 100vw"
                  className="object-cover"
                />
                {/* 매장 사진 기능이 생기기 전까지는 모든 매장이 카테고리 사진을 쓴다 — 그 매장의 실제 사진으로 오해하지 않게 표시 */}
                <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/45 to-transparent" />
                <span className="absolute bottom-2 right-3 text-label text-white/90">{t("写真はイメージです")}</span>
              </>
            )}
          </div>

          <div className="px-5 pt-5 sm:px-6 lg:px-0 lg:pt-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-caption text-muted">
                  {t(category?.ja)}
                  {area && ` / ${t(area.ja)}`}
                </p>
                <h1 className="text-h1 mt-1 break-words">{store.name}</h1>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <ShareButton title={shareTitle} url={`${SITE_URL}/coupons/${id}`} />
                {session?.user && (
                  <form action={toggleFavorite.bind(null, id)}>
                    <button
                      type="submit"
                      aria-label={isFavorited ? t("お気に入りから外す") : t("お気に入りに追加")}
                      aria-pressed={isFavorited}
                      className={`${iconButton} ${isFavorited ? "border-primary text-primary" : ""}`}
                    >
                      <Heart className="h-5 w-5" fill={isFavorited ? "currentColor" : "none"} strokeWidth={1.9} aria-hidden="true" />
                    </button>
                  </form>
                )}
              </div>
            </div>

            {(coupon.member_only || store.popular_with_japanese || store.line_available || avgRating !== null) && (
              <p className="mt-3 flex flex-wrap items-center gap-1.5">
                {coupon.member_only && <span className="tag text-foreground">{t("会員限定")}</span>}
                {store.popular_with_japanese && <span className="tag text-foreground">{t("日本人に人気")}</span>}
                {store.line_available && <span className="tag text-success">{t("日本語対応可能")}</span>}
                {avgRating !== null && (
                  <span className="ml-1 flex items-center gap-1 text-caption text-muted">
                    <Star className="h-3.5 w-3.5 text-primary" fill="currentColor" strokeWidth={0} aria-hidden="true" />
                    <span className="num text-foreground">{avgRating.toFixed(1)}</span>
                    <span>({t("{n}件の口コミ", { n: reviews.length })})</span>
                  </span>
                )}
              </p>
            )}
          </div>
        </div>

        {/* ---- クーポン ---- PC는 오른쪽에 붙어 따라오고, 모바일은 매장명 바로 아래 */}
        <div className="mt-6 px-5 sm:px-6 lg:col-span-5 lg:col-start-8 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:px-0">
          <div className="lg:sticky lg:top-24">
            <section aria-label={t("クーポン")} className="border border-foreground bg-card">
              <div className="p-5 lg:p-6">
                <p className="eyebrow text-primary">Coupon</p>
                <p className="font-display mt-2 text-[1.5rem] font-bold leading-snug lg:text-[1.75rem]">{coupon.title}</p>
                {coupon.discount_info && <p className="mt-1.5 text-body text-foreground/80">{coupon.discount_info}</p>}

                {(urgent || remaining !== null) && (
                  <p className="mt-3 flex flex-wrap items-center gap-1.5">
                    {urgent && (
                      <span className="tag tag-solid">{daysLeft <= 0 ? t("本日締切") : t("あと{daysLeft}日", { daysLeft })}</span>
                    )}
                    {remaining !== null && (
                      <span className={`tag ${isSoldOut ? "text-muted" : "text-primary"}`}>
                        {isSoldOut ? t("配布終了しました") : t("残り{remaining}枚", { remaining })}
                      </span>
                    )}
                  </p>
                )}

                {(coupon.regular_price || coupon.discounted_price) && (
                  <div className="mt-4 border-t border-border pt-4">
                    <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      {coupon.discounted_price && (
                        <span className="num text-[1.75rem] leading-none">₩{coupon.discounted_price.toLocaleString()}</span>
                      )}
                      {coupon.regular_price && (
                        <span className="num text-body font-normal text-muted line-through">₩{coupon.regular_price.toLocaleString()}</span>
                      )}
                      {discountRate !== null && <span className="tag tag-solid">-{discountRate}%</span>}
                    </p>
                    {jpyRate && coupon.discounted_price && (
                      <p className="mt-1 text-caption text-muted">{t("約{price}", { price: formatJpy(coupon.discounted_price, jpyRate) })}</p>
                    )}
                  </div>
                )}
              </div>

              {notStarted && (
                <p className="mx-5 mb-4 border-l-2 border-foreground pl-3 text-caption lg:mx-6">
                  {t("このクーポンは{date}から利用できます。", { date: coupon.valid_from })}
                </p>
              )}

              <dl className="border-t border-dashed border-foreground/40 px-5 py-1 lg:px-6">
                <div className="grid grid-cols-[5.5rem_1fr] gap-x-4 py-3 text-caption">
                  <dt className="font-bold text-muted">{t("利用期間")}</dt>
                  <dd className="num font-normal">
                    {coupon.valid_from} 〜 {coupon.valid_to}
                  </dd>
                </div>
                {coupon.usage_condition && (
                  <div className="grid grid-cols-[5.5rem_1fr] gap-x-4 border-t border-border py-3 text-caption">
                    <dt className="font-bold text-muted">{t("利用条件")}</dt>
                    <dd>{coupon.usage_condition}</dd>
                  </div>
                )}
              </dl>

              <div className="hidden border-t border-border p-6 lg:block">{cta}</div>
            </section>
            <AutoTranslatedNote />
          </div>
        </div>

        {/* ---- 店舗情報・ご利用方法・口コミ ---- */}
        <div className="px-5 pb-4 sm:px-6 lg:col-span-7 lg:px-0 lg:pb-0">
          {store.category === "medical" && (
            <div className="mt-8 border-l-2 border-foreground bg-background-alt px-4 py-3.5 text-caption text-foreground/80">
              <p className="font-bold text-foreground">{t("医療サービスについて")}</p>
              <p className="mt-1">
                {t("掲載情報は、特定の診断・治療・施術を医学的に推奨するものではありません。施術の効果・リスク・副作用・適応には個人差があります。施術を受ける前に、医療機関から十分な説明を受けてください。")}
              </p>
            </div>
          )}

          {(store.address || mapHref || store.business_hours || store.reservation_info) && (
            <section className="mt-10">
              <h2 className="text-h3 border-b border-foreground pb-2.5">{t("店舗情報")}</h2>
              <dl>
                {(store.address || mapHref) && (
                  <div className={infoRow}>
                    <dt className="text-caption font-bold text-muted">{t("住所")}</dt>
                    <dd>
                      {store.address && <p>{store.address}</p>}
                      {mapHref && (
                        <p className={store.address ? "mt-1.5" : ""}>
                          <a href={mapHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold">
                            <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span className="underline underline-offset-4">{t("地図で見る（Googleマップ）")}</span>
                          </a>
                        </p>
                      )}
                    </dd>
                  </div>
                )}
                {store.business_hours && (
                  <div className={infoRow}>
                    <dt className="text-caption font-bold text-muted">{t("営業時間")}</dt>
                    <dd className="flex flex-wrap items-center gap-2">
                      <span>{store.business_hours}</span>
                      {openNow !== null && (
                        <span className={`tag ${openNow ? "text-success" : "text-muted"}`}>{openNow ? t("営業中") : t("営業時間外")}</span>
                      )}
                    </dd>
                  </div>
                )}
                {store.reservation_info && (
                  <div className={infoRow}>
                    <dt className="text-caption font-bold text-muted">{t("予約")}</dt>
                    <dd>{store.reservation_info}</dd>
                  </div>
                )}
              </dl>
            </section>
          )}

          <section className="mt-10">
            <h2 className="text-h3 border-b border-foreground pb-2.5">{t("ご利用方法")}</h2>
            <ol className="text-body">
              <li className="flex gap-4 border-b border-border py-3.5">
                <span className="num w-5 shrink-0 text-primary">1</span>
                <span>
                  {t("「無料でGET」を押してクーポンを取得します。")}
                  {!session?.user && t("（ログインまたは会員登録が必要です）")}
                </span>
              </li>
              <li className="flex gap-4 border-b border-border py-3.5">
                <span className="num w-5 shrink-0 text-primary">2</span>
                <span>{t("マイページに表示されるQRコード（またはコード）を、お店で提示してください。")}</span>
              </li>
              <li className="flex gap-4 border-b border-border py-3.5">
                <span className="num w-5 shrink-0 text-primary">3</span>
                <span>
                  {t("{first}{second}", {
                    first: t("利用期間と利用条件をご確認のうえ、ご利用ください。"),
                    second: coupon.reusable_after_days
                      ? t("このクーポンは{reusable_after_days}日ごとに再取得できます。", { reusable_after_days: coupon.reusable_after_days })
                      : t("お一人様1回までご利用いただけます。"),
                  })}
                </span>
              </li>
            </ol>
            <p className="mt-3 text-caption text-muted">
              {t("ご不明な点やトラブルがあった場合は、")}
              <Link href="/support" className="font-bold text-foreground underline underline-offset-4">
                {t("お問い合わせ")}
              </Link>
              {t("からご連絡ください。")}
            </p>
          </section>

          <section className="mt-10">
            <h2 className="text-h3 flex items-baseline gap-2 border-b border-foreground pb-2.5">
              {t("口コミ")}
              <span className="num text-caption font-normal text-muted">{reviews.length}</span>
            </h2>

            {canReview && (
              <div className="mt-4">
                <ReviewForm storeId={store.id} couponId={id} initialRating={myReview?.rating} initialBody={myReview?.body} />
              </div>
            )}

            {reviews.length === 0 ? (
              <p className="border-b border-border py-8 text-center text-body text-muted">{t("まだ口コミはありません。")}</p>
            ) : (
              <ul>
                {reviews.map((review) => {
                  const canDelete = session?.user?.id === review.user_id || isAdmin;
                  return (
                    <li key={review.id} className="border-b border-border py-5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-0.5" role="img" aria-label={`${review.rating} / 5`}>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              className={`h-4 w-4 ${n <= review.rating ? "text-primary" : "text-border"}`}
                              fill="currentColor"
                              strokeWidth={0}
                              aria-hidden="true"
                            />
                          ))}
                        </div>
                        {canDelete && (
                          <form action={deleteReview.bind(null, review.id, id)}>
                            <ConfirmSubmit
                              message={t("この口コミを削除しますか？")}
                              ariaLabel={t("口コミを削除")}
                              className="-m-2 p-2 text-muted transition-colors hover:text-primary"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </ConfirmSubmit>
                          </form>
                        )}
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-body">{review.body}</p>
                      {review.photo_url && (
                        <div className="relative mt-3 aspect-video w-full max-w-[240px] overflow-hidden bg-background-alt">
                          <Image src={review.photo_url} alt="" fill sizes="240px" className="object-cover" />
                        </div>
                      )}
                      <p className="mt-2 text-label text-muted">
                        {review.users?.nickname ?? t("会員")}
                        <span className="num ml-2 font-normal">{dateKST(review.created_at)}</span>
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* モバイルでは画面下部に固定して常に見える状態にする（店頭で提示する導線を優先）。
          下部タブバーと同じ --bottom-nav-h を基準にするので、機種によってタブバーの
          高さが変わっても隙間がずれない。 */}
      <div className="sticky bottom-[var(--bottom-nav-h)] z-10 mt-6 border-t border-foreground bg-background px-5 py-3 sm:px-6 lg:hidden">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          {discountRate !== null && <span className="num shrink-0 text-[1.25rem] text-primary">-{discountRate}%</span>}
          <div className="min-w-0 flex-1">{cta}</div>
        </div>
      </div>
    </main>
  );
}
