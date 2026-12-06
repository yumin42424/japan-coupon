"use client";

import { useT } from "@/i18n/client";

const won = (n: number) => `₩${n.toLocaleString("ko-KR")}`;

// 할인 전 금액 · 할인액 · 실제 결제액. 직원 화면과 손님 마이페이지가 같은 표를 쓴다.
export function AmountTable({ bill, discount, paid, percent }: { bill: number; discount: number; paid: number; percent: number | null }) {
  const t = useT();
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-lg bg-background px-4 py-3 text-left text-body">
      <dt className="text-muted">{t("お会計金額")}</dt>
      <dd className="text-right">{won(bill)}</dd>
      <dt className="text-muted">{percent ? t("割引（{percent}%）", { percent }) : t("割引")}</dt>
      <dd className="text-right text-primary">-{won(discount)}</dd>
      <dt className="font-bold">{t("お支払い金額")}</dt>
      <dd className="text-right text-h3 font-bold">{won(paid)}</dd>
    </dl>
  );
}
