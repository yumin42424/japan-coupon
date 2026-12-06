import { todayKST, addDaysKST, isBeforeStart } from "@/lib/date";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Heart, Ticket, CheckCircle2, ChevronRight, Pencil, Sparkles, Settings, Coins, MailWarning, TicketCheck, Clock } from "lucide-react";
import { auth, signOut } from "@/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { CATEGORIES, AREAS, type CategoryValue } from "@/lib/taxonomy";
import { CATEGORY_ICONS } from "@/lib/taxonomy-icons";
import { CouponQR, QrFullscreenButton } from "@/components/coupon-qr";
import { AmountTable } from "@/components/amount-table";
import { fetchMyUseAmounts } from "@/lib/sales";
import { resendVerificationEmail } from "./verify-actions";
import { POINT_UI_VISIBLE } from "@/lib/point-policy";
import { getStaffStoreIds } from "@/lib/staff";
import { getT } from "@/i18n/server";
import { translateRows } from "@/i18n/content";
import { COUPON_EVENT_TEXT, COUPON_TEXT } from "@/i18n/content-fields";

type CouponEventItem = {
  id?: string;
  created_at: string;
  reissue_key?: string;
  coupons: {
    id: string;
    title: string;
    discount_info: string | null;
    valid_to: string;
    // GETしたクーポン一覧でだけ読む値(利用開始日・掲載状態)
    valid_from?: string | null;
    is_active?: boolean;
    usage_condition: string | null;
    stores: { name: string; category: string; is_active?: boolean } | null;
  } | null;
};

export default async function MyPage({
  searchParams,
}: {
  searchParams: Promise<{ resent?: string }>;
}) {
  const t = await getT();
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }
  const { resent } = await searchParams;
  const userId = session.user.id;
  const today = todayKST();

  const [profileRes, categoriesRes, areasRes, favoritedRes, issuedRes, usedRes, allCouponsRes, pointsRes, staffStoreIds, useAmounts] =
    await Promise.all([
      supabaseAdmin
        .from("users")
        .select("nickname, email, travel_date, email_verified_at")
        .eq("id", userId)
        .maybeSingle(),
      supabaseAdmin.from("user_interest_categories").select("category").eq("user_id", userId),
      supabaseAdmin.from("user_interest_areas").select("area").eq("user_id", userId),
      supabaseAdmin
        .from("coupon_events")
        .select("created_at, coupons(id, title, discount_info, valid_to, usage_condition, stores(name, category))")
        .eq("user_id", userId)
        .eq("event_type", "favorite")
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("coupon_events")
        .select("id, created_at, reissue_key, coupons(id, title, discount_info, valid_from, valid_to, is_active, usage_condition, stores(name, category, is_active))")
        .eq("user_id", userId)
        .eq("event_type", "issue")
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("coupon_events")
        .select("created_at, reissue_key, coupons(id, title, discount_info, valid_to, usage_condition, stores(name, category))")
        .eq("user_id", userId)
        .eq("event_type", "use")
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("coupons")
        .select("id, title, discount_info, valid_to, usage_condition, stores!inner(id, name, category, area)")
        .eq("is_active", true)
        .eq("stores.is_active", true)
        .eq("is_demo", false)
        .eq("stores.is_demo", false)
        .gte("valid_to", today),
      supabaseAdmin.from("point_events").select("points").eq("user_id", userId),
      getStaffStoreIds(userId),
      fetchMyUseAmounts(userId),
    ]);

  const profile = profileRes.data;
  // LINEログインで作られた会員は実メールがなく "line_...@line.local" の仮アドレスが入っているので、画面には出さない
  const hasPlaceholderEmail = !!profile?.email?.endsWith("@line.local");
  const pointBalance = ((pointsRes.data ?? []) as { points: number }[]).reduce(
    (sum, p) => sum + p.points,
    0
  );
  const myCategories = ((categoriesRes.data ?? []) as { category: string }[]).map(
    (row) => CATEGORIES.find((c) => c.value === row.category)
  );
  const myAreas = ((areasRes.data ?? []) as { area: string }[]).map((row) =>
    AREAS.find((a) => a.value === row.area)
  );
  const favorited = await translateRows((favoritedRes.data ?? []) as unknown as CouponEventItem[], COUPON_EVENT_TEXT);
  const issued = await translateRows((issuedRes.data ?? []) as unknown as CouponEventItem[], COUPON_EVENT_TEXT);
  const used = await translateRows((usedRes.data ?? []) as unknown as CouponEventItem[], COUPON_EVENT_TEXT);
  // 재사용 가능한 쿠폰은 (쿠폰, reissue_key) 조합이 "한 번의 GET~사용 사이클"이라서,
  // coupon_id만으로 묶으면 예전 사이클의 사용 기록이 새로 GET한 걸 덮어써버린다.
  const usedCycleKeys = new Set<string>(
    used.flatMap((u) => (u.coupons?.id ? [`${u.coupons.id}::${u.reissue_key ?? "0"}`] : []))
  );

  const myCategoryValues = new Set<string>(myCategories.flatMap((c) => (c ? [c.value] : [])));
  const myAreaValues = new Set<string>(myAreas.flatMap((a) => (a ? [a.value] : [])));
  const issuedCouponIds = new Set<string>(
    issued.flatMap((i) => (i.coupons?.id ? [i.coupons.id] : []))
  );

  type RecommendedCoupon = {
    id: string;
    title: string;
    discount_info: string | null;
    valid_to: string;
    usage_condition: string | null;
    stores: { id: string; name: string; category: string; area: string } | null;
  };
  const allCoupons = await translateRows((allCouponsRes.data ?? []) as unknown as RecommendedCoupon[], COUPON_TEXT);
  const recommended = allCoupons
    .filter(
      (c) =>
        c.stores &&
        !issuedCouponIds.has(c.id) &&
        (myCategoryValues.has(c.stores.category) || myAreaValues.has(c.stores.area))
    )
    .slice(0, 4)
    .map((c) => ({ created_at: "", coupons: c }));

  const cycleKey = (couponId: string, reissueKey?: string) => `${couponId}::${reissueKey ?? "0"}`;

  // 実際に店頭で見せる場面を最優先するため、GETしたクーポンは「利用可能」を先頭に並び替える
  const sortedIssued = [...issued].sort((a, b) => {
    const aUsable =
      a.coupons && !usedCycleKeys.has(cycleKey(a.coupons.id, a.reissue_key)) && a.coupons.valid_to >= today;
    const bUsable =
      b.coupons && !usedCycleKeys.has(cycleKey(b.coupons.id, b.reissue_key)) && b.coupons.valid_to >= today;
    return aUsable === bUsable ? 0 : aUsable ? -1 : 1;
  });

  const soonCutoffStr = addDaysKST(3);
  const expiringSoon = sortedIssued.filter(
    (i) =>
      i.coupons &&
      !usedCycleKeys.has(cycleKey(i.coupons.id, i.reissue_key)) &&
      i.coupons.valid_to >= today &&
      i.coupons.valid_to <= soonCutoffStr
  );

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-h1 font-display tracking-tight">
        {t("マイページ")}
      </h1>

      {!profile?.email_verified_at && !hasPlaceholderEmail && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 p-3 text-body text-primary">
          <MailWarning className="h-4 w-4 shrink-0" />
          <span className="flex-1">
            {resent === "1"
              ? t("確認メールを再送しました。")
              : resent === "error"
                ? t("確認メールを送信できませんでした。時間をおいてもう一度お試しください。")
                : resent === "limited"
                  ? t("再送の回数が多すぎます。しばらくしてからもう一度お試しください。")
                  : t("メールアドレスがまだ確認されていません。")}
          </span>
          {resent !== "1" && (
            <form action={resendVerificationEmail}>
              <button type="submit" className="font-semibold underline underline-offset-2">
                {t("確認メールを再送する")}
              </button>
            </form>
          )}
        </div>
      )}

      {staffStoreIds.length > 0 && (
        <Link
          href="/staff/redeem"
          className="mt-4 flex items-center gap-2 rounded-xl border border-border bg-card p-3 text-body font-medium transition hover:bg-background"
        >
          <TicketCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span className="flex-1">{t("店舗スタッフ用：クーポンの使用処理")}</span>
          <ChevronRight className="h-4 w-4 text-muted" aria-hidden="true" />
        </Link>
      )}

      {expiringSoon.length > 0 && (
        <div className="mt-4 rounded-xl border border-primary/30 bg-primary/5 p-3 text-body text-primary">
          <p className="flex items-center gap-1.5 font-semibold">
            <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
            {t("{n}件のクーポンがまもなく期限切れです", { n: expiringSoon.length })}
          </p>
          <ul className="mt-1.5 flex flex-col gap-0.5 text-caption">
            {expiringSoon.map((i) => (
              <li key={i.coupons!.id}>
                {i.coupons!.stores?.name}「{i.coupons!.title}」— {t("{date}まで", { date: i.coupons!.valid_to })}
              </li>
            ))}
          </ul>
        </div>
      )}

      <section className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-elevated">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-h3">{profile?.nickname}</p>
            <p className="text-caption text-muted">
              {hasPlaceholderEmail ? t("LINEアカウントでログイン中") : profile?.email}
            </p>
            {POINT_UI_VISIBLE && (
              <Link
                href="/mypage/points"
                className="mt-1.5 flex items-center gap-1 text-body font-bold text-primary hover:underline"
              >
                <Coins className="h-4 w-4" />
                {pointBalance.toLocaleString()}
                <span className="font-normal text-muted">{t("ポイント")}</span>
                <ChevronRight className="h-4 w-4 text-muted" />
              </Link>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/mypage/settings"
              aria-label="settings"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-border transition hover:bg-background"
            >
              <Settings className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/onboarding"
              className="flex items-center gap-1.5 rounded-lg border border-border px-3.5 py-1.5 text-caption font-medium transition hover:bg-background"
            >
              <Pencil className="h-3.5 w-3.5" />
              {t("編集")}
            </Link>
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/" });
              }}
            >
              <button
                type="submit"
                className="rounded-lg px-2.5 py-1.5 text-caption font-medium text-muted underline-offset-4 transition-colors hover:text-foreground hover:underline"
              >
                {t("ログアウト")}
              </button>
            </form>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2 border-t border-border pt-4 text-caption">
          <p>
            <span className="text-muted">
              {t("旅行予定日:")}{" "}
            </span>
            {profile?.travel_date ?? (
              <span className="text-muted">
                {t("未設定")}
              </span>
            )}
          </p>
          <p>
            <span className="text-muted">
              {t("興味カテゴリ:")}{" "}
            </span>
            {myCategories.length
              ? myCategories.map((c) => t(c?.ja)).join(", ")
              : <span className="text-muted">{t("未設定")}</span>}
          </p>
          <p>
            <span className="text-muted">
              {t("関心エリア:")}{" "}
            </span>
            {myAreas.length
              ? myAreas.map((a) => t(a?.ja)).join(", ")
              : <span className="text-muted">{t("未設定")}</span>}
          </p>
        </div>
      </section>

      {(myCategoryValues.size > 0 || myAreaValues.size > 0) && recommended.length > 0 && (
        <CouponListSection
          icon={Sparkles}
          titleJa={t("あなたへのおすすめ")}
          items={recommended}
        />
      )}

      <CouponListSection icon={Heart} titleJa={t("お気に入りクーポン")} items={favorited} />
      <CouponListSection
        icon={Ticket}
        titleJa={t("GETしたクーポン")}
        items={sortedIssued}
        usedCycleKeys={usedCycleKeys}
        today={today}
      />
      <CouponListSection icon={CheckCircle2} titleJa={t("使用済みクーポン")} items={used} useAmounts={useAmounts} />
    </main>
  );
}

async function CouponListSection({
  icon: Icon,
  titleJa,
  items,
  usedCycleKeys,
  today,
  useAmounts,
}: {
  icon: React.ComponentType<{ className?: string }>;
  titleJa: string;
  items: CouponEventItem[];
  usedCycleKeys?: Set<string>;
  today?: string;
  // 使用済み一覧だけ: お店で入力された金額（割引前・割引・お支払い）
  useAmounts?: Map<string, { bill: number; discount: number; paid: number }>;
}) {
  const t = await getT();
  return (
    <section className="mt-8">
      <h2 className="flex items-center gap-2 text-h3">
        <Icon className="h-5 w-5 text-primary" />
        {titleJa}
      </h2>
      {items.length === 0 ? (
        <p className="mt-2 text-body text-muted">
          {t("まだありません")}
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {items.map((item, i) => {
            const coupon = item.coupons;
            if (!coupon) return null;
            const isUsed = usedCycleKeys?.has(`${coupon.id}::${item.reissue_key ?? "0"}`);
            const isExpired = !isUsed && !!today && coupon.valid_to < today;
            // 掲載停止中のクーポン・店舗は店頭で処理できない(サーバーが断る)ので、QRを出さずにそう伝える
            const isPaused = !isUsed && !isExpired && (coupon.is_active === false || coupon.stores?.is_active === false);
            const notStartedFrom = !!today && isBeforeStart(coupon.valid_from, today) ? coupon.valid_from : null;
            const CategoryIcon = coupon.stores?.category
              ? CATEGORY_ICONS[coupon.stores.category as CategoryValue]
              : null;
            return (
              <li key={`${coupon.id}-${i}`}>
                <div className="rounded-2xl border border-border bg-card p-4 shadow-card transition hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-elevated">
                  <Link href={`/coupons/${coupon.id}`} className="flex items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      {CategoryIcon && <CategoryIcon className="h-5 w-5" strokeWidth={2} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-caption text-muted">{coupon.stores?.name}</span>
                      <span className="mt-0.5 block truncate text-h3 text-primary">{coupon.title}</span>
                      <span className="mt-0.5 block text-caption text-muted">
                        {t("利用期間: ")}{t("{date}まで", { date: coupon.valid_to })}
                      </span>
                      {coupon.usage_condition && (
                        <span className="mt-0.5 block truncate text-caption text-muted">
                          {coupon.usage_condition}
                        </span>
                      )}
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-muted" />
                  </Link>
                  {(() => {
                    const a = useAmounts?.get(`${coupon.id}::${item.reissue_key ?? "0"}`);
                    return a ? (
                      <div className="mt-3 border-t border-border pt-3">
                        <AmountTable bill={a.bill} discount={a.discount} paid={a.paid} percent={null} />
                      </div>
                    ) : null;
                  })()}
                  {usedCycleKeys && (
                    <div className="mt-3 border-t border-border pt-3">
                      {isUsed ? (
                        <p className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-1 text-caption font-medium text-success">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {t("利用済み")}
                        </p>
                      ) : isExpired ? (
                        <p className="inline-flex items-center gap-1.5 rounded-full bg-border px-2.5 py-1 text-caption font-medium text-muted">
                          {t("期限切れ")}
                        </p>
                      ) : isPaused ? (
                        <p className="inline-flex items-center gap-1.5 rounded-full bg-border px-2.5 py-1 text-caption font-medium text-muted">
                          {t("現在ご利用いただけません")}
                        </p>
                      ) : item.id ? (
                        <div>
                          {notStartedFrom ? (
                            <p className="inline-flex items-center gap-1.5 rounded-full bg-border px-2.5 py-1 text-caption font-medium text-foreground">
                              {t("このクーポンは{date}から利用できます。", { date: notStartedFrom })}
                            </p>
                          ) : (
                            <p className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-caption font-medium text-primary">
                              {t("利用可能")}
                            </p>
                          )}
                          <p className="mt-2 text-caption text-muted">
                            {t("店舗でこのQRコード（またはコード）を提示してください")}
                          </p>
                          <div className="mt-2 flex items-center gap-3">
                            <CouponQR code={item.id} />
                            <p className="min-w-0 select-all break-all rounded-lg bg-background px-2.5 py-1.5 font-mono text-caption">
                              {item.id}
                            </p>
                          </div>
                          <QrFullscreenButton code={item.id} storeName={coupon.stores?.name} title={coupon.title} />
                          <p className="mt-1.5 text-label text-muted">
                            {t("※電波が届きにくい場所に備えて、QRコードとコードをスクリーンショットで保存しておくと安心です。")}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
