import "server-only";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { isMissingColumnError } from "@/lib/audit";
import { fetchAllRows } from "@/lib/fetch-all";
import { dayKST, monthKST, normalizePercent, type SalesRow } from "@/lib/redemption";

// 결제 금액 기록용 컬럼(coupons.discount_percent, coupon_events.bill_amount 등)은
// db/migrations/20261206_sales_and_community.sql 로 추가된다. 운영 DB에 아직 없으면 화면이 멈추지 않고
// "금액 기록 준비 전"으로 동작하도록, 이 파일의 함수들은 컬럼이 없을 때 오류 대신 빈 값을 돌려준다.

const AMOUNT_COLUMNS = ["bill_amount", "discount_amount", "paid_amount"];
const isMissingAny = (error: { code?: string | null; message?: string | null } | null, columns: string[]) =>
  columns.some((c) => isMissingColumnError(error, c));

// 쿠폰의 할인율(%). 컬럼이 없거나 값이 없으면 null.
export async function getCouponDiscountPercent(couponId: string): Promise<number | null> {
  const { data, error } = await supabaseAdmin.from("coupons").select("discount_percent").eq("id", couponId).maybeSingle();
  if (error) return null;
  return normalizePercent((data as { discount_percent?: unknown } | null)?.discount_percent);
}

// 금액 기록 컬럼이 DB에 있는가(한 행만 읽어 본다).
export async function salesColumnsReady(): Promise<boolean> {
  const { error } = await supabaseAdmin.from("coupon_events").select("bill_amount").limit(1);
  return !isMissingAny(error, AMOUNT_COLUMNS);
}

export type SalesEvent = SalesRow & { createdAt: string; couponTitle: string };

type SalesQueryRow = {
  id: string;
  created_at: string;
  bill_amount: number | null;
  discount_amount: number | null;
  paid_amount: number | null;
  coupons: { title: string; store_id: string; is_demo: boolean; stores: { name: string } | null } | null;
};

// 쿠폰 사용 기록을 금액과 함께 읽는다(데모 쿠폰 제외). storeIds를 주면 그 매장들만, since(ISO)를 주면 그 뒤만.
export async function fetchSalesEvents(opts: { storeIds?: string[]; since?: string } = {}): Promise<{
  ready: boolean;
  events: SalesEvent[];
}> {
  if (!(await salesColumnsReady())) return { ready: false, events: [] };
  if (opts.storeIds && opts.storeIds.length === 0) return { ready: true, events: [] };
  const rows = await fetchAllRows<SalesQueryRow>("sales events", (from, to) => {
    let q = supabaseAdmin
      .from("coupon_events")
      .select("id, created_at, bill_amount, discount_amount, paid_amount, coupons!inner(title, store_id, is_demo, stores(name))")
      .eq("event_type", "use")
      .eq("coupons.is_demo", false);
    if (opts.storeIds) q = q.in("coupons.store_id", opts.storeIds);
    if (opts.since) q = q.gte("created_at", opts.since);
    return q.order("id").range(from, to) as unknown as PromiseLike<{
      data: SalesQueryRow[] | null;
      error: { code?: string; message: string } | null;
    }>;
  });
  return {
    ready: true,
    events: rows
      .filter((r) => r.coupons)
      .map((r) => ({
        storeId: r.coupons!.store_id,
        storeName: r.coupons!.stores?.name ?? "",
        couponTitle: r.coupons!.title,
        createdAt: r.created_at,
        bill: r.bill_amount,
        discount: r.discount_amount,
        paid: r.paid_amount,
      })),
  };
}

// 한 회원의 사용 기록별 금액(마이페이지용). 키 = `${coupon_id}::${reissue_key}`.
export async function fetchMyUseAmounts(userId: string): Promise<Map<string, { bill: number; discount: number; paid: number }>> {
  const result = new Map<string, { bill: number; discount: number; paid: number }>();
  const { data, error } = await supabaseAdmin
    .from("coupon_events")
    .select("coupon_id, reissue_key, bill_amount, discount_amount, paid_amount")
    .eq("user_id", userId)
    .eq("event_type", "use")
    .not("bill_amount", "is", null);
  if (error) return result;
  for (const r of (data ?? []) as {
    coupon_id: string;
    reissue_key: string | null;
    bill_amount: number;
    discount_amount: number | null;
    paid_amount: number;
  }[]) {
    result.set(`${r.coupon_id}::${r.reissue_key ?? "0"}`, { bill: r.bill_amount, discount: r.discount_amount ?? 0, paid: r.paid_amount });
  }
  return result;
}

// 사용 기록 저장. 금액 컬럼이 없으면(마이그레이션 전) 금액 없이 저장해서 사용 처리 자체는 멈추지 않는다.
// 처리자 컬럼(redeemed_by)이 없을 때도 같은 방식으로 뺀다(기존 동작 유지).
export async function insertUseEvent(
  row: { coupon_id: string; user_id: string; reissue_key: string },
  extras: { redeemed_by?: string; bill_amount?: number; discount_amount?: number; paid_amount?: number }
): Promise<{ error: { code?: string; message: string } | null; droppedAmounts: boolean; droppedAudit: boolean }> {
  let payload: Record<string, unknown> = { ...row, event_type: "use", ...extras };
  let droppedAmounts = false;
  let droppedAudit = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    const { error } = await supabaseAdmin.from("coupon_events").insert(payload);
    if (!error) return { error: null, droppedAmounts, droppedAudit };
    if (!droppedAmounts && isMissingAny(error, AMOUNT_COLUMNS) && "bill_amount" in payload) {
      const { bill_amount: _b, discount_amount: _d, paid_amount: _p, ...rest } = payload;
      void _b; void _d; void _p;
      payload = rest;
      droppedAmounts = true;
      continue;
    }
    if (!droppedAudit && isMissingColumnError(error, "redeemed_by") && "redeemed_by" in payload) {
      const { redeemed_by: _r, ...rest } = payload;
      void _r;
      payload = rest;
      droppedAudit = true;
      continue;
    }
    return { error, droppedAmounts, droppedAudit };
  }
  return { error: { message: "insert retries exhausted" }, droppedAmounts, droppedAudit };
}

// 매장 「売上」 화면에 쓰는 기간 경계(한국 시간). 화면 렌더링 안에서 현재 시각을 직접 읽지 않도록 여기서 계산한다.
export function salesWindows(now = Date.now()) {
  const nowIso = new Date(now).toISOString();
  return {
    since: new Date(now - 35 * 24 * 60 * 60 * 1000).toISOString(),
    today: dayKST(nowIso),
    thisMonth: monthKST(nowIso),
    dailyFrom: dayKST(new Date(now - 14 * 24 * 60 * 60 * 1000).toISOString()),
  };
}
