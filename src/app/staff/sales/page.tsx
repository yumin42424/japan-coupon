import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { getRedeemActor } from "@/lib/staff";
import { fetchSalesEvents, salesWindows } from "@/lib/sales";
import { dailySales, dayKST, monthKST, summarizeSales, type StoreSales } from "@/lib/redemption";
import { formatDateTimeKST } from "@/lib/date";
import { getT } from "@/i18n/server";

const won = (n: number) => `₩${n.toLocaleString("ko-KR")}`;

// 매장용 「売上」: 이 직원이 맡은 매장의 쿠폰 이용 매출(오늘·이번 달·최근 14일·최근 내역). 서버가 확인한 매장 ID로만 읽는다.
export default async function StaffSalesPage() {
  const t = await getT();
  const session = await auth();
  if (!session?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent("/staff/sales")}`);
  const who = await getRedeemActor();
  if (!who) notFound();
  const storeIds = [...who.actor.staffStoreIds];

  if (storeIds.length === 0) {
    return (
      <main className="mx-auto max-w-md px-5 py-8">
        <h1 className="text-h2 font-display">{t("売上")}</h1>
        <p className="mt-3 text-body text-muted">
          {t("担当店舗が登録されていません。運営者の方は管理画面のダッシュボードで全店舗の売上を確認できます。")}
        </p>
        <Link href="/admin" className="mt-3 inline-block text-body font-medium text-primary underline underline-offset-4">
          {t("管理画面へ")}
        </Link>
      </main>
    );
  }

  const { since, today, thisMonth, dailyFrom } = salesWindows();
  const { ready, events } = await fetchSalesEvents({ storeIds, since });
  const todayTotals = summarizeSales(events.filter((e) => dayKST(e.createdAt) === today));
  const monthTotals = summarizeSales(events.filter((e) => monthKST(e.createdAt) === thisMonth));
  const days = dailySales(events).filter((d) => d.day > dailyFrom);
  const recent = [...events].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 20);
  const sum = (rows: StoreSales[]) =>
    rows.reduce((a, r) => ({ uses: a.uses + r.uses, bill: a.bill + r.bill, discount: a.discount + r.discount, paid: a.paid + r.paid }), {
      uses: 0, bill: 0, discount: 0, paid: 0,
    });
  const tt = sum(todayTotals);
  const mt = sum(monthTotals);

  return (
    <main className="mx-auto max-w-md px-5 py-8">
      <h1 className="text-h2 font-display">{t("売上")}</h1>
      {!ready && (
        <p className="mt-3 rounded-xl border border-dashed border-border p-4 text-caption text-muted">
          {t("お会計金額の記録は、データベースの設定が終わると始まります。")}
        </p>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-card">
          <p className="text-caption text-muted">{t("今日")}</p>
          <p className="mt-1 text-h2 font-bold">{won(tt.paid)}</p>
          <p className="text-caption text-muted">{t("{n}件の利用", { n: tt.uses })}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-card">
          <p className="text-caption text-muted">{t("今月")}</p>
          <p className="mt-1 text-h2 font-bold">{won(mt.paid)}</p>
          <p className="text-caption text-muted">{t("{n}件の利用", { n: mt.uses })}</p>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 rounded-2xl border border-border bg-card p-4 text-body shadow-card">
        <dt className="col-span-2 text-caption font-bold text-muted">{t("今月のクーポン利用")}</dt>
        <dt className="text-muted">{t("お会計合計")}</dt>
        <dd className="text-right">{won(mt.bill)}</dd>
        <dt className="text-muted">{t("割引合計")}</dt>
        <dd className="text-right text-primary">-{won(mt.discount)}</dd>
        <dt className="font-bold">{t("お支払い合計")}</dt>
        <dd className="text-right font-bold">{won(mt.paid)}</dd>
      </dl>

      {monthTotals.length > 1 && (
        <ul className="mt-3 divide-y divide-border rounded-2xl border border-border bg-card text-caption">
          {monthTotals.map((s) => (
            <li key={s.storeId} className="flex justify-between gap-3 px-4 py-2.5">
              <span className="truncate font-medium">{s.storeName}</span>
              <span className="shrink-0">
                {t("{n}件の利用", { n: s.uses })}{t(" ・ ")}{won(s.paid)}
              </span>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-8 text-h3">{t("日別（直近14日）")}</h2>
      {days.length === 0 ? (
        <p className="mt-2 text-body text-muted">{t("まだありません")}</p>
      ) : (
        <ul className="mt-2 divide-y divide-border rounded-2xl border border-border bg-card text-caption">
          {days.map((d) => (
            <li key={d.day} className="flex justify-between gap-3 px-4 py-2.5">
              <span>{d.day}</span>
              <span>
                {t("{n}件の利用", { n: d.uses })}{t(" ・ ")}<b>{won(d.paid)}</b>
              </span>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-8 text-h3">{t("最近の利用")}</h2>
      {recent.length === 0 ? (
        <p className="mt-2 text-body text-muted">{t("まだありません")}</p>
      ) : (
        <ul className="mt-2 divide-y divide-border rounded-2xl border border-border bg-card text-caption">
          {recent.map((e, i) => (
            <li key={`${e.createdAt}-${i}`} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <span className="min-w-0">
                <span className="block text-muted">{formatDateTimeKST(e.createdAt)}</span>
                <span className="block truncate font-medium">{e.couponTitle}</span>
              </span>
              <span className="shrink-0 text-right">
                {typeof e.bill === "number" && <span className="block text-muted line-through">{won(e.bill)}</span>}
                <span className="block font-bold">{typeof e.paid === "number" ? won(e.paid) : "—"}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
