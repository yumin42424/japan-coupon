import { Users, Eye, Ticket, CheckCircle2, CalendarHeart, Repeat } from "lucide-react";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdminPage } from "@/lib/admin";
import { fetchAllRows } from "@/lib/fetch-all";
import { fetchSalesEvents } from "@/lib/sales";
import { monthKST, summarizeSales, type StoreSales } from "@/lib/redemption";
import { CATEGORIES, AREAS } from "@/lib/taxonomy";

type UserRow = {
  id: string;
  acquisition_source: string | null;
  travel_date: string | null;
  created_at: string;
  last_login_at: string | null;
};

type CouponEventRow = {
  event_type: "view" | "issue" | "use";
  coupons: {
    store_id: string;
    stores: { id: string; name: string } | null;
  } | null;
};

const REVISIT_THRESHOLD_MS = 5 * 60 * 1000; // 가입 직후 자동로그인과 구분하기 위한 최소 간격

export default async function AdminPage() {
  await requireAdminPage();
  // 한 번에 1,000행까지만 오므로(Supabase 기본값) 전부 나눠 읽는다 — 그렇지 않으면 기록이 1,000건을 넘는 순간 통계가 멈춘다.
  const [userRows, interestAreaRows, interestCategoryRows, couponEventRows] = await Promise.all([
    fetchAllRows("admin dashboard users", (from, to) =>
      supabaseAdmin
        .from("users")
        .select("id, acquisition_source, travel_date, created_at, last_login_at")
        .order("id")
        .range(from, to)
    ),
    fetchAllRows("admin dashboard interest areas", (from, to) =>
      supabaseAdmin.from("user_interest_areas").select("area").order("user_id").order("area").range(from, to)
    ),
    fetchAllRows("admin dashboard interest categories", (from, to) =>
      supabaseAdmin
        .from("user_interest_categories")
        .select("category")
        .order("user_id")
        .order("category")
        .range(from, to)
    ),
    fetchAllRows("admin dashboard coupon events", (from, to) =>
      supabaseAdmin
        .from("coupon_events")
        .select("event_type, coupons!inner(store_id, is_demo, stores(id, name))")
        .eq("coupons.is_demo", false)
        .in("event_type", ["view", "issue", "use"])
        .order("id")
        .range(from, to)
    ),
  ]);

  const users = userRows as UserRow[];

  // 매장별 매출(쿠폰 사용 시 입력된 결제 금액). 금액 컬럼이 DB에 없으면 ready=false.
  const sales = await fetchSalesEvents();
  const thisMonth = monthKST(new Date().toISOString());
  const salesAll = summarizeSales(sales.events);
  const salesThisMonth = summarizeSales(sales.events.filter((e) => monthKST(e.createdAt) === thisMonth));
  const totalUsers = users.length;

  // 유입경로
  const sourceCounts = new Map<string, number>();
  for (const u of users) {
    const src = u.acquisition_source || "direct";
    sourceCounts.set(src, (sourceCounts.get(src) ?? 0) + 1);
  }

  // 관심 카테고리
  const categoryCounts = new Map<string, number>();
  for (const row of interestCategoryRows as { category: string }[]) {
    categoryCounts.set(row.category, (categoryCounts.get(row.category) ?? 0) + 1);
  }

  // 관심 지역 (지역별 회원 지표로 사용)
  const areaCounts = new Map<string, number>();
  for (const row of interestAreaRows as { area: string }[]) {
    areaCounts.set(row.area, (areaCounts.get(row.area) ?? 0) + 1);
  }

  // 여행예정일
  const withTravelDate = users.filter((u) => u.travel_date).length;
  const monthCounts = new Map<string, number>();
  for (const u of users) {
    if (!u.travel_date) continue;
    const month = u.travel_date.slice(0, 7); // YYYY-MM
    monthCounts.set(month, (monthCounts.get(month) ?? 0) + 1);
  }
  const sortedMonths = [...monthCounts.entries()].sort((a, b) =>
    a[0].localeCompare(b[0])
  );

  // 쿠폰 조회/발급/사용 + 업체별 집계
  const events = couponEventRows as unknown as CouponEventRow[];
  let viewCount = 0;
  let issueCount = 0;
  let useCount = 0;
  const storeStats = new Map<
    string,
    { name: string; view: number; issue: number; use: number }
  >();

  for (const e of events) {
    if (e.event_type === "view") viewCount++;
    else if (e.event_type === "issue") issueCount++;
    else if (e.event_type === "use") useCount++;

    const store = e.coupons?.stores;
    if (store) {
      const entry =
        storeStats.get(store.id) ?? { name: store.name, view: 0, issue: 0, use: 0 };
      entry[e.event_type]++;
      storeStats.set(store.id, entry);
    }
  }

  // 재방문율 (마지막 로그인이 가입 시점보다 충분히 뒤인 회원 비율)
  const revisitors = users.filter((u) => {
    if (!u.last_login_at) return false;
    const diffMs =
      new Date(u.last_login_at).getTime() - new Date(u.created_at).getTime();
    return diffMs > REVISIT_THRESHOLD_MS;
  }).length;
  const revisitRate = totalUsers
    ? Math.round((revisitors / totalUsers) * 1000) / 10
    : 0;

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-h1 font-display tracking-tight">
        管理者ダッシュボード
      </h1>

      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
        <StatCard icon={Users} ja="会員登録数" value={totalUsers} />
        <StatCard icon={Eye} ja="クーポン閲覧数" value={viewCount} />
        <StatCard icon={Ticket} ja="クーポン発行数" value={issueCount} />
        <StatCard icon={CheckCircle2} ja="クーポン使用数" value={useCount} />
        <StatCard icon={CalendarHeart} ja="旅行予定日 登録者" value={withTravelDate} />
        <StatCard icon={Repeat} ja="再訪問率" value={`${revisitRate}%`} />
      </div>

      <Section ja="流入経路">
        <SimpleTable
          rows={[...sourceCounts.entries()].sort((a, b) => b[1] - a[1])}
          renderLabel={(key) => key}
        />
      </Section>

      <Section ja="興味カテゴリ">
        <SimpleTable
          rows={[...categoryCounts.entries()].sort((a, b) => b[1] - a[1])}
          renderLabel={(key) => {
            const c = CATEGORIES.find((x) => x.value === key);
            return c?.ja ?? key;
          }}
        />
      </Section>

      <Section ja="関心エリア（地域別会員）">
        <SimpleTable
          rows={[...areaCounts.entries()].sort((a, b) => b[1] - a[1])}
          renderLabel={(key) => {
            const a = AREAS.find((x) => x.value === key);
            return a?.ja ?? key;
          }}
        />
      </Section>

      <Section ja="旅行予定日（月別）">
        <SimpleTable rows={sortedMonths} renderLabel={(key) => key} />
      </Section>

      <Section ja="店舗別 利用状況">
        <div className="mt-2 overflow-x-auto rounded-2xl border border-border bg-card shadow-card">
          <table className="w-full text-body">
            <thead>
              <tr className="border-b border-border text-left text-caption text-muted">
                <th className="py-2.5 pl-4 pr-4 font-medium">
                  店舗名
                </th>
                <th className="py-2.5 pr-4 font-medium">
                  閲覧
                </th>
                <th className="py-2.5 pr-4 font-medium">
                  発行
                </th>
                <th className="py-2.5 pr-4 font-medium">
                  使用
                </th>
                <th className="py-2.5 pr-4 font-medium">
                  使用率
                </th>
              </tr>
            </thead>
            <tbody>
              {[...storeStats.values()].length === 0 && (
                <tr>
                  <td className="py-4 pl-4 text-caption text-muted" colSpan={5}>
                    データがありません
                  </td>
                </tr>
              )}
              {[...storeStats.values()].map((s) => (
                <tr key={s.name} className="border-b border-border last:border-0">
                  <td className="py-2.5 pl-4 pr-4 font-medium">{s.name}</td>
                  <td className="py-2.5 pr-4 text-muted">{s.view}</td>
                  <td className="py-2.5 pr-4 text-muted">{s.issue}</td>
                  <td className="py-2.5 pr-4 text-muted">{s.use}</td>
                  <td className="py-2.5 pr-4 font-medium text-primary">
                    {s.issue ? `${Math.round((s.use / s.issue) * 1000) / 10}%` : "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section ja="クーポン利用の売上（店舗別）">
        <p className="mt-1 text-caption text-muted">
          店頭でクーポンを使用処理したときに入力された「お会計金額（割引前）」から集計しています。金額が入力されていない利用は件数だけに含まれます。
        </p>
        {!sales.ready ? (
          <p className="mt-2 rounded-xl border border-dashed border-border p-4 text-caption text-muted">
            金額の記録は、db/apply/apply-sales-community.sql を Supabase の SQL Editor で実行すると始まります。
          </p>
        ) : (
          <>
            <SalesTable title={`今月（${thisMonth}）`} rows={salesThisMonth} />
            <SalesTable title="累計" rows={salesAll} />
          </>
        )}
      </Section>
    </main>
  );
}

function StatCard({
  icon: Icon,
  ja,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  ja: string;
  value: string | number;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-card">
      <div className="flex items-center gap-1.5 text-caption text-muted">
        <Icon className="h-3.5 w-3.5" />
        <span>{ja}</span>
      </div>
      <p className="mt-1.5 text-h1 font-display tracking-tight text-primary">{value}</p>
    </div>
  );
}

function Section({
  ja,
  children,
}: {
  ja: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-10">
      <h2 className="text-h2 font-display">{ja}</h2>
      {children}
    </section>
  );
}

function SimpleTable({
  rows,
  renderLabel,
}: {
  rows: [string, number][];
  renderLabel: (key: string) => string;
}) {
  if (!rows.length) {
    return (
      <p className="mt-2 text-body text-muted">
        データがありません
      </p>
    );
  }
  return (
    <ul className="mt-2 flex flex-col gap-1 text-body">
      {rows.map(([key, count]) => (
        <li
          key={key}
          className="flex justify-between border-b border-border py-1.5"
        >
          <span>{renderLabel(key)}</span>
          <span className="font-medium">{count}</span>
        </li>
      ))}
    </ul>
  );
}

const won = (n: number) => `₩${n.toLocaleString("ko-KR")}`;

function SalesTable({ title, rows }: { title: string; rows: StoreSales[] }) {
  const total = rows.reduce(
    (a, r) => ({ uses: a.uses + r.uses, bill: a.bill + r.bill, discount: a.discount + r.discount, paid: a.paid + r.paid }),
    { uses: 0, bill: 0, discount: 0, paid: 0 }
  );
  return (
    <div className="mt-3">
      <p className="text-caption font-bold text-muted">{title}</p>
      <div className="mt-1 overflow-x-auto rounded-2xl border border-border bg-card shadow-card">
        <table className="w-full text-body">
          <thead>
            <tr className="border-b border-border text-left text-caption text-muted">
              <th className="py-2.5 pl-4 pr-4 font-medium">店舗名</th>
              <th className="py-2.5 pr-4 font-medium">利用件数</th>
              <th className="py-2.5 pr-4 font-medium">お会計合計</th>
              <th className="py-2.5 pr-4 font-medium">割引合計</th>
              <th className="py-2.5 pr-4 font-medium">お支払い合計</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td className="py-4 pl-4 text-caption text-muted" colSpan={5}>
                  データがありません
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.storeId} className="border-b border-border last:border-0">
                <td className="py-2.5 pl-4 pr-4 font-medium">{r.storeName}</td>
                <td className="py-2.5 pr-4 text-muted">
                  {r.uses}
                  {r.usesWithAmount < r.uses && <span className="text-caption">（金額あり {r.usesWithAmount}）</span>}
                </td>
                <td className="py-2.5 pr-4 text-muted">{won(r.bill)}</td>
                <td className="py-2.5 pr-4 text-muted">-{won(r.discount)}</td>
                <td className="py-2.5 pr-4 font-medium text-primary">{won(r.paid)}</td>
              </tr>
            ))}
            {rows.length > 1 && (
              <tr className="bg-background font-bold">
                <td className="py-2.5 pl-4 pr-4">合計</td>
                <td className="py-2.5 pr-4">{total.uses}</td>
                <td className="py-2.5 pr-4">{won(total.bill)}</td>
                <td className="py-2.5 pr-4">-{won(total.discount)}</td>
                <td className="py-2.5 pr-4 text-primary">{won(total.paid)}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
