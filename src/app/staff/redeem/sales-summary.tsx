import { fetchSalesEvents } from "@/lib/sales";
import { monthKST, summarizeSales } from "@/lib/redemption";
import { formatDateTimeKST } from "@/lib/date";
import { getT } from "@/i18n/server";

const won = (n: number) => `₩${n.toLocaleString("ko-KR")}`;

// 매장 직원 화면 아래의 "이번 달 쿠폰 이용" 요약. 직원이 담당하는 매장의 기록만 읽는다(서버가 검증한 매장 ID 목록).
export async function StaffSalesSummary({ storeIds }: { storeIds: readonly string[] }) {
  const t = await getT();
  if (storeIds.length === 0) return null;
  const thisMonth = monthKST(new Date().toISOString());
  // 이번 달 1일 0시(한국 시간)부터
  const since = new Date(`${thisMonth}-01T00:00:00+09:00`).toISOString();
  const { ready, events } = await fetchSalesEvents({ storeIds: [...storeIds], since });

  if (!ready) {
    return (
      <p className="mt-8 rounded-xl border border-dashed border-border p-4 text-caption text-muted">
        {t("お会計金額の記録は、データベースの設定が終わると始まります。")}
      </p>
    );
  }

  const stores = summarizeSales(events);
  const recent = [...events].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 10);

  return (
    <section className="mt-10">
      <h2 className="text-h3">{t("今月のクーポン利用")}</h2>
      {stores.length === 0 ? (
        <p className="mt-2 text-body text-muted">{t("まだありません")}</p>
      ) : (
        <>
          {stores.map((s) => (
            <dl key={s.storeId} className="mt-3 grid grid-cols-2 gap-2 rounded-2xl border border-border bg-card p-4 text-body shadow-card">
              <dt className="col-span-2 text-caption font-bold text-muted">{s.storeName}</dt>
              <dt className="text-muted">{t("利用件数")}</dt>
              <dd className="text-right font-bold">{s.uses}</dd>
              <dt className="text-muted">{t("お会計合計")}</dt>
              <dd className="text-right">{won(s.bill)}</dd>
              <dt className="text-muted">{t("割引合計")}</dt>
              <dd className="text-right text-primary">-{won(s.discount)}</dd>
              <dt className="font-bold">{t("お支払い合計")}</dt>
              <dd className="text-right font-bold">{won(s.paid)}</dd>
            </dl>
          ))}
          <h3 className="mt-6 text-body font-bold">{t("最近の利用")}</h3>
          <ul className="mt-2 divide-y divide-border rounded-2xl border border-border bg-card text-caption">
            {recent.map((e, i) => (
              <li key={`${e.createdAt}-${i}`} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <span className="min-w-0">
                  <span className="block text-muted">{formatDateTimeKST(e.createdAt)}</span>
                  <span className="block truncate font-medium">{e.couponTitle}</span>
                </span>
                <span className="shrink-0 text-right font-bold">{typeof e.paid === "number" ? won(e.paid) : "—"}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
