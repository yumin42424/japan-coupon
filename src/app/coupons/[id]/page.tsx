import { todayKST } from "@/lib/date";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import {
  Heart,
  Languages,
  CalendarClock,
  CheckCircle2,
  Lock,
  MapPin,
  Clock,
  PhoneCall,
  Info,
  Flame,
  Timer,
  Users,
  Star,
  Trash2,
} from "lucide-react";
import { auth } from "@/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getIsAdmin } from "@/lib/admin";
import { CATEGORIES, AREAS } from "@/lib/taxonomy";
import { CATEGORY_ICONS, AreaIcon } from "@/lib/taxonomy-icons";
import { CATEGORY_IMAGES } from "@/lib/taxonomy-images";
import { daysUntil, isUrgentDeadline } from "@/lib/urgency";
import { isOpenNow } from "@/lib/business-hours";
import { getKrwToJpyRate, formatJpy } from "@/lib/exchange-rate";
import { computeReissueKey } from "@/lib/reissue";
import { storeMapUrl } from "@/lib/map-link";
import { issueCoupon, toggleFavorite, deleteReview } from "./actions";
import { SubmitButton } from "@/components/submit-button";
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
  const CategoryIcon = category ? CATEGORY_ICONS[category.value] : null;
  const discountRate =
    coupon.regular_price && coupon.discounted_price
      ? Math.round((1 - coupon.discounted_price / coupon.regular_price) * 100)
      : null;
  const openNow = isOpenNow(storedCoupon.stores.business_hours);
  const mapHref = storeMapUrl(storedCoupon.stores);
  const jpyRate = await getKrwToJpyRate();
  const shareTitle = `${store.name}｜${coupon.title}`;

  return (
    <main className="mx-auto max-w-md px-6 pb-10 pt-0">
      <ViewTracker couponId={id} />

      {/* 写真バナー — カード一覧と同じカテゴリ写真を使い、実店舗の写真がなくても
          「アイコンだけ」より商品として魅力的に見えるようにする */}
      <div className="relative -mx-6 aspect-[16/10] w-[calc(100%+3rem)] overflow-hidden bg-primary/10 sm:mx-0 sm:w-full sm:rounded-b-3xl">
        {CATEGORY_IMAGES[store.category] && (
          <Image
            src={CATEGORY_IMAGES[store.category]}
            alt=""
            fill
            priority
            sizes="(min-width: 448px) 448px, 100vw"
            className="object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/5 to-black/0" />

        <span className="absolute left-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-primary shadow-soft">
          {CategoryIcon && <CategoryIcon className="h-5 w-5" strokeWidth={2.25} />}
        </span>

        <div className="absolute right-4 top-4 flex items-center gap-2">
          <ShareButton title={shareTitle} url={`${SITE_URL}/coupons/${id}`} />
          {session?.user && (
            <form action={toggleFavorite.bind(null, id)}>
              <button
                type="submit"
                aria-label={isFavorited ? t("お気に入りから外す") : t("お気に入りに追加")}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full backdrop-blur-sm transition focus-visible:ring-4 focus-visible:ring-white/40 ${
                  isFavorited ? "bg-primary text-white" : "bg-white/80 text-foreground hover:bg-white"
                }`}
              >
                <Heart className="h-5 w-5" fill={isFavorited ? "currentColor" : "none"} strokeWidth={2} />
              </button>
            </form>
          )}
        </div>

        <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-2 p-4">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-1 text-caption text-white/85">
              <span>{t(category?.ja)}</span>
              <span>{t("・")}</span>
              <span className="flex items-center gap-0.5">
                <AreaIcon className="h-3 w-3" />
                {t(area?.ja)}
              </span>
            </p>
            <h1 className="mt-0.5 break-words text-h1 text-white">{store.name}</h1>
          </div>
          {/* 매장 사진 기능이 생기기 전까지는 모든 매장이 카테고리 사진을 쓴다 — 그 매장의 실제 사진으로 오해하지 않게 표시 */}
          {CATEGORY_IMAGES[store.category] && <span className="shrink-0 text-label text-white/75">{t("写真はイメージです")}</span>}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {coupon.member_only && (
          <span className="flex items-center gap-0.5 rounded-full bg-primary/10 px-2 py-0.5 text-caption text-primary">
            <Lock className="h-2.5 w-2.5" />
            {t("会員限定")}
          </span>
        )}
        {store.popular_with_japanese && (
          <span className="flex items-center gap-0.5 rounded-full bg-orange-500/10 px-2 py-0.5 text-caption font-medium text-orange-500">
            <Flame className="h-2.5 w-2.5" />
            {t("日本人に人気")}
          </span>
        )}
        {avgRating !== null && (
          <span className="flex items-center gap-1 text-caption text-muted">
            <Star className="h-3.5 w-3.5 text-primary" fill="currentColor" strokeWidth={0} />
            <span className="font-semibold text-foreground">{avgRating.toFixed(1)}</span>
            <span>({t("{n}件の口コミ", { n: reviews.length })})</span>
          </span>
        )}
      </div>

      <div className="mt-3 overflow-hidden rounded-2xl border border-border bg-card shadow-elevated">
          <div className="bg-primary/10 px-5 py-4">
            <p className="text-2xl font-extrabold tracking-tight text-primary">{coupon.title}</p>
            <p className="mt-0.5 text-sm font-medium text-foreground/70">{coupon.discount_info}</p>
            {(urgent || remaining !== null) && (
              <p className="mt-2 flex flex-wrap items-center gap-1.5">
                {urgent && (
                  <span className="flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">
                    <Timer className="h-3 w-3" />
                    {daysLeft <= 0 ? t("本日締切") : t("あと{daysLeft}日", { daysLeft })}
                  </span>
                )}
                {remaining !== null && (
                  <span
                    className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${
                      isSoldOut
                        ? "bg-border text-muted"
                        : "bg-orange-500/15 text-orange-500"
                    }`}
                  >
                    <Users className="h-3 w-3" />
                    {isSoldOut ? t("配布終了しました") : t("残り{remaining}枚", { remaining })}
                  </span>
                )}
              </p>
            )}
            {(coupon.regular_price || coupon.discounted_price) && (
              <>
                <p className="mt-1.5 flex items-center gap-2">
                  {coupon.regular_price && (
                    <span className="text-sm text-muted line-through">
                      ₩{coupon.regular_price.toLocaleString()}
                    </span>
                  )}
                  {coupon.discounted_price && (
                    <span className="text-lg font-bold">₩{coupon.discounted_price.toLocaleString()}</span>
                  )}
                  {discountRate !== null && (
                    <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">
                      -{discountRate}%
                    </span>
                  )}
                </p>
                {jpyRate && coupon.discounted_price && (
                  <p className="text-caption text-muted">
                    {t("約{price}", { price: formatJpy(coupon.discounted_price, jpyRate) })}
                  </p>
                )}
              </>
            )}
          </div>
          <div className="flex flex-col gap-2 px-5 py-4 text-sm">
            <p className="flex items-center gap-2 text-muted">
              <CalendarClock className="h-4 w-4 shrink-0" />
              {t("利用期間: ")}{coupon.valid_from} 〜 {coupon.valid_to}
            </p>
            {coupon.usage_condition && (
              <p className="flex items-center gap-2 text-muted">
                <Info className="h-4 w-4 shrink-0" />
                {coupon.usage_condition}
              </p>
            )}
            {store.address && (
              <p className="flex items-center gap-2 text-muted">
                <MapPin className="h-4 w-4 shrink-0" />
                {store.address}
              </p>
            )}
            {mapHref && (
              <a
                href={mapHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 font-medium text-primary underline underline-offset-4"
              >
                <MapPin className="h-4 w-4 shrink-0" />
                {t("地図で見る（Googleマップ）")}
              </a>
            )}
            {store.business_hours && (
              <p className="flex items-center gap-2 text-muted">
                <Clock className="h-4 w-4 shrink-0" />
                {store.business_hours}
                {openNow !== null && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      openNow ? "bg-success/10 text-success" : "bg-border text-muted"
                    }`}
                  >
                    {openNow ? t("営業中") : t("営業時間外")}
                  </span>
                )}
              </p>
            )}
            {store.reservation_info && (
              <p className="flex items-center gap-2 text-muted">
                <PhoneCall className="h-4 w-4 shrink-0" />
                {store.reservation_info}
              </p>
            )}
            {store.line_available && (
              <p className="flex items-center gap-2 text-success">
                <Languages className="h-4 w-4 shrink-0" />
                {t("日本語対応可能")}
              </p>
            )}
          </div>
        </div>
        <AutoTranslatedNote />

      {store.category === "medical" && (
        <div className="mt-4 flex gap-2 rounded-2xl border border-border bg-card px-4 py-3.5 text-xs leading-relaxed text-muted">
          <Info className="h-4 w-4 shrink-0 text-primary" />
          <p>
            <span className="block font-bold text-foreground">{t("医療サービスについて")}</span>
            {t("掲載情報は、特定の診断・治療・施術を医学的に推奨するものではありません。施術の効果・リスク・副作用・適応には個人差があります。施術を受ける前に、医療機関から十分な説明を受けてください。")}
          </p>
        </div>
      )}

      <div className="mt-4 rounded-xl border border-border bg-card px-4 py-3.5 text-caption text-muted">
        <p className="text-body font-bold text-foreground">{t("ご利用方法")}</p>
        <ol className="mt-1.5 list-decimal space-y-1 pl-4">
          <li>
            {t("「無料でGET」を押してクーポンを取得します。")}
            {!session?.user && t("（ログインまたは会員登録が必要です）")}
          </li>
          <li>{t("マイページに表示されるQRコード（またはコード）を、お店で提示してください。")}</li>
          <li>
            {t("{first}{second}", {
              first: t("利用期間と利用条件をご確認のうえ、ご利用ください。"),
              second: coupon.reusable_after_days
                ? t("このクーポンは{reusable_after_days}日ごとに再取得できます。", { reusable_after_days: coupon.reusable_after_days })
                : t("お一人様1回までご利用いただけます。"),
            })}
          </li>
        </ol>
        <p className="mt-2">
          {t("ご不明な点やトラブルがあった場合は、")}
          <Link href="/support" className="font-medium text-primary underline underline-offset-4">
            {t("お問い合わせ")}
          </Link>
          {t("からご連絡ください。")}
        </p>
      </div>

      {/* モバイルでは画面下部に固定して常に見える状態にする（店頭で提示する導線を優先）。
          下部タブバーと同じ --bottom-nav-h を基準にするので、機種によってタブバーの
          高さが変わっても隙間がずれない。 */}
      <div className="sticky bottom-[var(--bottom-nav-h)] z-10 -mx-6 mt-6 border-t border-border bg-background/95 px-6 py-3 backdrop-blur-md md:static md:mx-0 md:mt-6 md:border-0 md:bg-transparent md:px-0 md:py-0 md:backdrop-blur-none">
        <div className="flex items-center gap-3 md:block">
          {discountRate !== null && (
            <span className="shrink-0 text-lg font-extrabold text-primary md:hidden">
              -{discountRate}%
            </span>
          )}
          <div className="min-w-0 flex-1">
            {alreadyIssued ? (
              <div className="flex flex-col gap-2">
                {issueResult === "done" && (
                  <p role="status" className="flex items-center gap-2 text-body font-bold text-success">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {t("クーポンをGETしました")}
                  </p>
                )}
                {usedThisCycle ? (
                  <p className="flex items-center justify-center gap-2 rounded-lg border border-border bg-card px-4 py-3 text-center text-body font-medium text-success">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    {t("利用済み")}
                  </p>
                ) : isExpired ? (
                  <p className="flex items-center justify-center gap-2 rounded-lg border border-border bg-card px-4 py-3 text-center text-sm font-medium text-muted">
                    <CalendarClock className="h-4 w-4" />
                    {t("有効期限が終了しました")}
                  </p>
                ) : isUnavailable ? (
                  <p className="flex items-center justify-center gap-2 rounded-lg border border-border bg-card px-4 py-3 text-center text-sm font-medium text-muted">
                    <Info className="h-4 w-4" />
                    {t("現在ご利用いただけません")}
                  </p>
                ) : issueId ? (
                  // 매장 계산대에서 바로 보여 줄 수 있게, 마이페이지에 가지 않아도 여기서 QR을 크게 띄운다
                  <QrFullscreenButton code={issueId} storeName={store.name} title={coupon.title} variant="primary" label={t("お店でQRを見せる")} />
                ) : null}
                <Link href="/mypage" className="text-center text-caption font-medium text-muted underline underline-offset-4 hover:text-foreground">
                  {t("マイページで見る")}
                </Link>
              </div>
            ) : isUnavailable ? (
              <p className="flex items-center justify-center gap-2 rounded-lg border border-border bg-card px-4 py-3 text-center text-sm font-medium text-muted md:py-3.5">
                <Info className="h-4 w-4" />
                {t("現在ご利用いただけません")}
              </p>
            ) : isExpired ? (
              <p className="flex items-center justify-center gap-2 rounded-lg border border-border bg-card px-4 py-3 text-center text-sm font-medium text-muted md:py-3.5">
                <CalendarClock className="h-4 w-4" />
                {t("有効期限が終了しました")}
              </p>
            ) : isSoldOut ? (
              <p className="flex items-center justify-center gap-2 rounded-lg border border-border bg-card px-4 py-3 text-center text-sm font-medium text-muted md:py-3.5">
                <Users className="h-4 w-4" />
                {t("先着順の受付は終了しました")}
              </p>
            ) : (
              <form action={issueCoupon.bind(null, id)}>
                {(issue === "unavailable" || issueResult === "failed") && (
                  <p role="alert" className="mb-2 flex items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-center text-caption text-muted">
                    <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {t("ただいまこのクーポンを発行できません。しばらくしてからもう一度お試しください。")}
                  </p>
                )}
                <SubmitButton
                  pendingLabel={t("処理中…")}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3.5 text-body font-bold text-primary-foreground disabled:cursor-wait disabled:opacity-70"
                >
                  {t("無料でGET")}
                </SubmitButton>
              </form>
            )}
          </div>
        </div>
      </div>

      <div className="mt-8 flex flex-col gap-3">
        <h2 className="flex items-center gap-1.5 text-sm font-bold">
          {t("口コミ")}
          <span className="text-muted">({reviews.length})</span>
        </h2>

        {canReview && <ReviewForm storeId={store.id} couponId={id} initialRating={myReview?.rating} initialBody={myReview?.body} />}

        {reviews.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-xs text-muted">
            {t("まだ口コミはありません。")}
          </p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {reviews.map((review) => {
              const canDelete = session?.user?.id === review.user_id || isAdmin;
              return (
                <li key={review.id} className="rounded-2xl border border-border bg-card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className={`h-3.5 w-3.5 ${n <= review.rating ? "text-primary" : "text-border"}`}
                          fill={n <= review.rating ? "currentColor" : "none"}
                          strokeWidth={0}
                        />
                      ))}
                    </div>
                    {canDelete && (
                      <form action={deleteReview.bind(null, review.id, id)}>
                        <button
                          type="submit"
                          aria-label={t("口コミを削除")}
                          className="text-muted transition hover:text-primary focus-visible:ring-4 focus-visible:ring-primary/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </form>
                    )}
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{review.body}</p>
                  {review.photo_url && (
                    <div className="relative mt-2 aspect-video w-full max-w-[240px] overflow-hidden rounded-xl bg-border">
                      <Image src={review.photo_url} alt="" fill sizes="240px" className="object-cover" />
                    </div>
                  )}
                  <p className="mt-2 flex items-center gap-1 text-[11px] text-muted">
                    <span>{review.users?.nickname ?? t("会員")}</span>
                    <span>{t("・")}</span>
                    <span>{new Date(review.created_at).toISOString().slice(0, 10)}</span>
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}
