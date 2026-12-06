import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { MapPin, Clock, PhoneCall } from "lucide-react";
import { auth } from "@/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getRedeemActor } from "@/lib/staff";
import { getCouponDiscountPercent } from "@/lib/sales";
import { isBeforeStart, todayKST } from "@/lib/date";
import { CATEGORIES, AREAS } from "@/lib/taxonomy";
import { getT } from "@/i18n/server";

type StoreRow = {
  id: string;
  name: string;
  category: string;
  area: string;
  address: string | null;
  business_hours: string | null;
  reservation_info: string | null;
  is_active: boolean;
};
type CouponRow = {
  id: string;
  store_id: string;
  title: string;
  discount_info: string | null;
  valid_from: string | null;
  valid_to: string;
  is_active: boolean;
  quantity_limit: number | null;
};

// 매장용 「店舗情報」: 사이트에 실린 우리 매장 정보와 쿠폰 상태(공개·기간·남은 수량)를 보여 준다. 수정은 운영에 요청한다.
export default async function StaffStorePage() {
  const t = await getT();
  const session = await auth();
  if (!session?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent("/staff/store")}`);
  const who = await getRedeemActor();
  if (!who) notFound();
  const storeIds = [...who.actor.staffStoreIds];

  if (storeIds.length === 0) {
    return (
      <main className="mx-auto max-w-md px-5 py-8">
        <h1 className="text-h2 font-display">{t("店舗情報")}</h1>
        <p className="mt-3 text-body text-muted">{t("担当店舗が登録されていません。")}</p>
      </main>
    );
  }

  const [{ data: storeData }, { data: couponData }] = await Promise.all([
    supabaseAdmin
      .from("stores")
      .select("id, name, category, area, address, business_hours, reservation_info, is_active")
      .in("id", storeIds)
      .order("name"),
    supabaseAdmin
      .from("coupons")
      .select("id, store_id, title, discount_info, valid_from, valid_to, is_active, quantity_limit")
      .in("store_id", storeIds)
      .order("valid_to", { ascending: false }),
  ]);
  const stores = (storeData ?? []) as StoreRow[];
  const coupons = (couponData ?? []) as CouponRow[];
  const today = todayKST();
  const extras = new Map(
    await Promise.all(
      coupons.map(async (c) => {
        const [percent, issued] = await Promise.all([
          getCouponDiscountPercent(c.id),
          c.quantity_limit != null
            ? supabaseAdmin
                .from("coupon_events")
                .select("id", { count: "exact", head: true })
                .eq("coupon_id", c.id)
                .eq("event_type", "issue")
                .then((r) => r.count ?? 0)
            : Promise.resolve(0),
        ]);
        return [c.id, { percent, issued }] as const;
      })
    )
  );

  const couponStatus = (c: CouponRow, storeActive: boolean) => {
    if (!c.is_active || !storeActive) return { label: t("非公開"), className: "bg-border text-muted" };
    if (c.valid_to < today) return { label: t("期限切れ"), className: "bg-border text-muted" };
    if (isBeforeStart(c.valid_from, today)) return { label: t("開始前"), className: "bg-primary/10 text-primary" };
    return { label: t("掲載中"), className: "bg-success/10 text-success" };
  };

  return (
    <main className="mx-auto max-w-md px-5 py-8">
      <h1 className="text-h2 font-display">{t("店舗情報")}</h1>
      {stores.map((s) => (
        <section key={s.id} className="mt-4 rounded-2xl border border-border bg-card p-4 shadow-card">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-caption text-muted">
                {t(CATEGORIES.find((c) => c.value === s.category)?.ja ?? s.category)}
                {t(" ・ ")}
                {t(AREAS.find((a) => a.value === s.area)?.ja ?? s.area)}
              </p>
              <h2 className="text-h3">{s.name}</h2>
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-label font-bold ${s.is_active ? "bg-success/10 text-success" : "bg-border text-muted"}`}>
              {s.is_active ? t("掲載中") : t("非公開")}
            </span>
          </div>
          <div className="mt-3 flex flex-col gap-1.5 text-caption text-muted">
            {s.address && (
              <p className="flex items-start gap-1.5">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {s.address}
              </p>
            )}
            {s.business_hours && (
              <p className="flex items-start gap-1.5">
                <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {s.business_hours}
              </p>
            )}
            {s.reservation_info && (
              <p className="flex items-start gap-1.5">
                <PhoneCall className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {s.reservation_info}
              </p>
            )}
          </div>

          <h3 className="mt-4 text-body font-bold">{t("クーポン")}</h3>
          {coupons.filter((c) => c.store_id === s.id).length === 0 ? (
            <p className="mt-1 text-caption text-muted">{t("まだありません")}</p>
          ) : (
            <ul className="mt-2 flex flex-col gap-2">
              {coupons
                .filter((c) => c.store_id === s.id)
                .map((c) => {
                  const status = couponStatus(c, s.is_active);
                  const ex = extras.get(c.id);
                  return (
                    <li key={c.id} className="rounded-xl border border-border bg-background p-3">
                      <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 font-bold text-primary">{c.title}</p>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-label font-bold ${status.className}`}>{status.label}</span>
                      </div>
                      {c.discount_info && <p className="text-caption text-muted">{c.discount_info}</p>}
                      <p className="mt-1 text-caption text-muted">
                        {t("利用期間: ")}
                        {c.valid_from ?? ""} 〜 {c.valid_to}
                      </p>
                      {ex?.percent ? <p className="text-caption">{t("このクーポンの割引率: {percent}%", { percent: ex.percent })}</p> : null}
                      {c.quantity_limit != null && (
                        <p className="text-caption">{t("残り{remaining}枚", { remaining: Math.max(0, c.quantity_limit - (ex?.issued ?? 0)) })}</p>
                      )}
                    </li>
                  );
                })}
            </ul>
          )}
        </section>
      ))}
      <p className="mt-6 text-caption text-muted">
        {t("掲載内容やクーポンの変更・停止は、運営までご連絡ください。")}{" "}
        <Link href="/support" className="font-medium text-primary underline underline-offset-4">
          {t("お問い合わせ")}
        </Link>
      </p>
    </main>
  );
}
