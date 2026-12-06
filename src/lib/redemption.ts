// 매장에서 쿠폰을 쓸 때의 결제 금액 기록 규칙. 순수 함수라서 단위 테스트한다.
// (테스트가 tsc로 이 파일만 컴파일하므로 "@/" 별칭을 쓰지 않는다)
//
// 직원이 "할인 전 결제 금액"을 입력하면, 쿠폰의 할인율(discount_percent)로 할인액과 실제 결제액을 계산한다.
//   · 금액은 원화 정수. 할인액은 원 단위 버림(손님에게 불리하지 않게 하려면 매장이 정하면 됨 — 지금은 버림).
//   · 할인율이 있는 쿠폰은 금액이 필수(매출을 확인하기 위한 기능이라서), 없는 쿠폰(예: 음료 1잔 무료)은 금액을 선택으로 둔다.

export const MAX_BILL_KRW = 100_000_000;

export type RedemptionAmounts = { bill: number; discount: number; paid: number };

export type AmountResult =
  | { ok: true; amounts: RedemptionAmounts | null }
  | { ok: false; reason: "amount_required" | "amount_invalid" };

// "12,000" "₩12000" " 12000 " 같은 입력을 정수로. 비어 있으면 null, 숫자가 아니거나 범위를 벗어나면 undefined.
export function parseKrw(raw: unknown): number | null | undefined {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== "string" && typeof raw !== "number") return undefined;
  const text = String(raw).replace(/[\s,₩円]|ウォン|원/g, "");
  if (text === "") return null;
  if (!/^\d+$/.test(text)) return undefined;
  const n = Number(text);
  return Number.isSafeInteger(n) && n >= 1 && n <= MAX_BILL_KRW ? n : undefined;
}

// 할인율은 1~100 정수만 인정한다(그 밖의 값은 "할인율 없음").
export function normalizePercent(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 100 ? value : null;
}

export function computeRedemptionAmounts(rawBill: unknown, discountPercent: unknown): AmountResult {
  const percent = normalizePercent(discountPercent);
  const bill = parseKrw(rawBill);
  if (bill === undefined) return { ok: false, reason: "amount_invalid" };
  if (bill === null) return percent ? { ok: false, reason: "amount_required" } : { ok: true, amounts: null };
  const discount = percent ? Math.floor((bill * percent) / 100) : 0;
  return { ok: true, amounts: { bill, discount, paid: bill - discount } };
}

// 사용 기록들을 매장별로 합친다. 금액이 없는 기록(금액 기능 이전, 또는 금액 선택 쿠폰)은 건수에만 들어간다.
export type SalesRow = {
  storeId: string;
  storeName: string;
  bill: number | null;
  discount: number | null;
  paid: number | null;
};
export type StoreSales = {
  storeId: string;
  storeName: string;
  uses: number;
  usesWithAmount: number;
  bill: number;
  discount: number;
  paid: number;
};

export function summarizeSales(rows: SalesRow[]): StoreSales[] {
  const byStore = new Map<string, StoreSales>();
  for (const r of rows) {
    const s =
      byStore.get(r.storeId) ??
      { storeId: r.storeId, storeName: r.storeName, uses: 0, usesWithAmount: 0, bill: 0, discount: 0, paid: 0 };
    s.uses += 1;
    if (typeof r.bill === "number" && typeof r.paid === "number") {
      s.usesWithAmount += 1;
      s.bill += r.bill;
      s.discount += r.discount ?? 0;
      s.paid += r.paid;
    }
    byStore.set(r.storeId, s);
  }
  return [...byStore.values()].sort((a, b) => b.paid - a.paid || b.uses - a.uses || a.storeName.localeCompare(b.storeName));
}

// "2026-12" 처럼 한국 시간 기준 달(YYYY-MM). 매출 집계의 "이번 달" 구분에 쓴다.
export function monthKST(iso: string): string {
  return new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 7);
}

// "2026-12-06" 처럼 한국 시간 기준 날짜(YYYY-MM-DD). 매출의 날짜별 집계에 쓴다.
export function dayKST(iso: string): string {
  return new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// 날짜별(한국 시간) 건수·결제액 합계. 최근 날짜가 먼저.
export function dailySales(rows: { createdAt: string; paid: number | null }[]): { day: string; uses: number; paid: number }[] {
  const map = new Map<string, { day: string; uses: number; paid: number }>();
  for (const r of rows) {
    const day = dayKST(r.createdAt);
    const d = map.get(day) ?? { day, uses: 0, paid: 0 };
    d.uses += 1;
    d.paid += typeof r.paid === "number" ? r.paid : 0;
    map.set(day, d);
  }
  return [...map.values()].sort((a, b) => b.day.localeCompare(a.day));
}
