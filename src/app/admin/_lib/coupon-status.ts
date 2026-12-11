import type { BadgeTone } from "@/components/admin/status-badge";

// 쿠폰 목록과 대시보드가 같이 쓰는 상태 판정. 고객 화면에 실제로 보이는지를 기준으로 한다
// (공개 쿠폰 목록 /coupons 의 조건: 쿠폰 공개 + 매장 공개 + 데모 아님 + 종료일이 지나지 않음).
export type CouponStatusInput = {
  is_active: boolean;
  is_demo?: boolean | null;
  valid_to: string;
  stores: { is_active: boolean; is_demo: boolean } | null;
};

export function couponStatus(c: CouponStatusInput, today: string): { label: string; tone: BadgeTone } {
  if (c.is_demo) return { label: "데모", tone: "off" };
  if (c.valid_to < today) return { label: "만료", tone: "off" };
  if (!c.is_active) return { label: "비공개", tone: "plain" };
  if (!c.stores) return { label: "매장 확인 필요", tone: "warn" };
  if (!c.stores.is_active || c.stores.is_demo) return { label: "매장 비공개", tone: "warn" };
  return { label: "공개 중", tone: "live" };
}
