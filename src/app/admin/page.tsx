import Link from "next/link";
import * as Sentry from "@sentry/nextjs";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdminPage } from "@/lib/admin";
import { fetchAllRows } from "@/lib/fetch-all";
import { fetchSalesEvents } from "@/lib/sales";
import { monthKST, summarizeSales, type StoreSales } from "@/lib/redemption";
import { addDaysKST, todayKST } from "@/lib/date";
import { CATEGORIES, AREAS } from "@/lib/taxonomy";
import { PageHeader, SectionHeading } from "@/components/admin/page-header";
import { StatGroup, StatTile } from "@/components/admin/stat-tile";
import { Notice } from "@/components/admin/notice";
import { StatusBadge } from "@/components/admin/status-badge";
import { EmptyRow, NumTd, TableWrap, Td, Th } from "@/components/admin/data-table";
import { couponStatus } from "./_lib/coupon-status";
import { dateKST, daysAgoIso, nowIso } from "./_lib/time";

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

type RecentCoupon = {
  id: string;
  title: string;
  created_at: string;
  valid_to: string;
  is_active: boolean;
  stores: { name: string; is_active: boolean; is_demo: boolean } | null;
};
type RecentMember = { id: string; nickname: string; created_at: string };
type ExpiringCoupon = { id: string; title: string; valid_to: string; stores: { name: string } | null };

const REVISIT_THRESHOLD_MS = 5 * 60 * 1000; // 가입 직후 자동 로그인과 구분하기 위한 최소 간격
const EXPIRING_DAYS = 7;
const EXPIRING_LIMIT = 10;

// 건수만 세는 요청의 결과. 오류가 났거나 건수를 받지 못했으면 null(화면에는 0 대신 "읽지 못했습니다").
function countOf(res: { count: number | null; error: unknown }): number | null {
  return res.error || res.count == null ? null : res.count;
}

// 전부 읽어서 세는 집계. 읽다가 실패하면 null 을 돌려 그 구역만 오류 안내로 바꾼다(다른 구역은 그대로 보인다).
async function safe<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    Sentry.captureException(error);
    return null;
  }
}

function tally(keys: string[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  return [...counts.entries()];
}

export default async function AdminPage() {
  await requireAdminPage();

  const today = todayKST();
  const soon = addDaysKST(EXPIRING_DAYS);
  const since7 = daysAgoIso(7);
  const thisMonth = monthKST(nowIso());

  // 고객 화면(/coupons)에 실제로 보이는 쿠폰의 조건: 쿠폰 공개 + 매장 공개 + 데모 아님 + 종료일이 지나지 않음.
  const publicCouponCount = () =>
    supabaseAdmin
      .from("coupons")
      .select("id, stores!inner(id)", { count: "exact", head: true })
      .eq("is_active", true)
      .eq("is_demo", false)
      .eq("stores.is_active", true)
      .eq("stores.is_demo", false)
      .gte("valid_to", today);
  const eventCount = (type: "issue" | "use") =>
    supabaseAdmin
      .from("coupon_events")
      .select("id, coupons!inner(is_demo)", { count: "exact", head: true })
      .eq("event_type", type)
      .eq("coupons.is_demo", false)
      .gte("created_at", since7);

  const [
    couponTotalRes,
    couponPublicRes,
    couponExpiredRes,
    couponHiddenRes,
    storeTotalRes,
    storePublicRes,
    memberTotalRes,
    memberNewRes,
    issue7Res,
    use7Res,
    recentCouponsRes,
    recentMembersRes,
    expiringRes,
    userRows,
    interestAreaRows,
    interestCategoryRows,
    couponEventRows,
    sales,
  ] = await Promise.all([
    supabaseAdmin.from("coupons").select("id", { count: "exact", head: true }).eq("is_demo", false),
    publicCouponCount(),
    supabaseAdmin.from("coupons").select("id", { count: "exact", head: true }).eq("is_demo", false).lt("valid_to", today),
    supabaseAdmin
      .from("coupons")
      .select("id", { count: "exact", head: true })
      .eq("is_demo", false)
      .eq("is_active", false)
      .gte("valid_to", today),
    supabaseAdmin.from("stores").select("id", { count: "exact", head: true }).eq("is_demo", false),
    supabaseAdmin.from("stores").select("id", { count: "exact", head: true }).eq("is_demo", false).eq("is_active", true),
    supabaseAdmin.from("users").select("id", { count: "exact", head: true }),
    supabaseAdmin.from("users").select("id", { count: "exact", head: true }).gte("created_at", since7),
    eventCount("issue"),
    eventCount("use"),
    supabaseAdmin
      .from("coupons")
      .select("id, title, created_at, valid_to, is_active, stores(name, is_active, is_demo)")
      .eq("is_demo", false)
      .order("created_at", { ascending: false })
      .limit(5),
    supabaseAdmin.from("users").select("id, nickname, created_at").order("created_at", { ascending: false }).limit(5),
    supabaseAdmin
      .from("coupons")
      .select("id, title, valid_to, stores!inner(name)", { count: "exact" })
      .eq("is_active", true)
      .eq("is_demo", false)
      .eq("stores.is_active", true)
      .eq("stores.is_demo", false)
      .gte("valid_to", today)
      .lte("valid_to", soon)
      .order("valid_to", { ascending: true })
      .order("id", { ascending: true })
      .limit(EXPIRING_LIMIT),
    // 한 번에 1,000행까지만 오므로(Supabase 기본값) 전부 나눠 읽는다 — 그렇지 않으면 기록이 1,000건을 넘는 순간 통계가 멈춘다.
    safe(() =>
      fetchAllRows<UserRow>("admin dashboard users", (from, to) =>
        supabaseAdmin
          .from("users")
          .select("id, acquisition_source, travel_date, created_at, last_login_at")
          .order("id")
          .range(from, to)
      )
    ),
    safe(() =>
      fetchAllRows<{ area: string }>("admin dashboard interest areas", (from, to) =>
        supabaseAdmin.from("user_interest_areas").select("area").order("user_id").order("area").range(from, to)
      )
    ),
    safe(() =>
      fetchAllRows<{ category: string }>("admin dashboard interest categories", (from, to) =>
        supabaseAdmin.from("user_interest_categories").select("category").order("user_id").order("category").range(from, to)
      )
    ),
    safe(
      () =>
        fetchAllRows("admin dashboard coupon events", (from, to) =>
          supabaseAdmin
            .from("coupon_events")
            .select("event_type, coupons!inner(store_id, is_demo, stores(id, name))")
            .eq("coupons.is_demo", false)
            .in("event_type", ["view", "issue", "use"])
            .order("id")
            .range(from, to)
        ) as Promise<unknown[]>
    ),
    // 매장별 매출(쿠폰 사용 시 입력된 결제 금액). 금액 컬럼이 DB에 없으면 ready=false.
    safe(() => fetchSalesEvents()),
  ]);

  const couponTotal = countOf(couponTotalRes);
  const couponPublic = countOf(couponPublicRes);
  const couponExpired = countOf(couponExpiredRes);
  const couponHidden = countOf(couponHiddenRes);
  const storeTotal = countOf(storeTotalRes);
  const storePublic = countOf(storePublicRes);
  const memberTotal = countOf(memberTotalRes);
  const memberNew = countOf(memberNewRes);
  const issue7 = countOf(issue7Res);
  const use7 = countOf(use7Res);

  // 전체에서 공개 중·만료·비공개를 빼고 남는 것 = 쿠폰은 공개인데 매장이 비공개(또는 데모)라 고객에게 보이지 않는 쿠폰.
  const couponBlockedByStore =
    couponTotal !== null && couponPublic !== null && couponExpired !== null && couponHidden !== null
      ? Math.max(0, couponTotal - couponPublic - couponExpired - couponHidden)
      : 0;

  const recentCoupons = (recentCouponsRes.data ?? []) as unknown as RecentCoupon[];
  const recentMembers = (recentMembersRes.data ?? []) as RecentMember[];
  const expiringFailed = !!expiringRes.error || expiringRes.count == null;
  const expiring = (expiringFailed ? [] : (expiringRes.data ?? [])) as unknown as ExpiringCoupon[];
  const expiringTotal = expiringRes.count ?? 0;

  // 회원 분포(유입 경로·여행 예정월·재방문율)
  const users = userRows;
  const sourceRows = users ? tally(users.map((u) => u.acquisition_source || "direct")).sort((a, b) => b[1] - a[1]) : null;
  const travelRows = users
    ? tally(users.filter((u) => u.travel_date).map((u) => (u.travel_date as string).slice(0, 7))).sort((a, b) => a[0].localeCompare(b[0]))
    : null;
  const withTravelDate = users ? users.filter((u) => u.travel_date).length : null;
  // 재방문: 마지막 로그인이 가입 시점보다 충분히 뒤인 회원.
  const revisitors = users
    ? users.filter(
        (u) => !!u.last_login_at && new Date(u.last_login_at).getTime() - new Date(u.created_at).getTime() > REVISIT_THRESHOLD_MS
      ).length
    : null;
  const revisitRate =
    users && revisitors !== null ? (users.length ? `${Math.round((revisitors / users.length) * 1000) / 10}%` : "0%") : null;

  const categoryRows = interestCategoryRows ? tally(interestCategoryRows.map((r) => r.category)).sort((a, b) => b[1] - a[1]) : null;
  const areaRows = interestAreaRows ? tally(interestAreaRows.map((r) => r.area)).sort((a, b) => b[1] - a[1]) : null;

  // 쿠폰 조회·발급·사용(누적)과 매장별 집계
  const events = couponEventRows as CouponEventRow[] | null;
  let viewCount = 0;
  let issueCount = 0;
  let useCount = 0;
  const storeStats = new Map<string, { id: string; name: string; view: number; issue: number; use: number }>();
  for (const e of events ?? []) {
    if (e.event_type === "view") viewCount++;
    else if (e.event_type === "issue") issueCount++;
    else if (e.event_type === "use") useCount++;

    const store = e.coupons?.stores;
    if (store) {
      const entry = storeStats.get(store.id) ?? { id: store.id, name: store.name, view: 0, issue: 0, use: 0 };
      entry[e.event_type]++;
      storeStats.set(store.id, entry);
    }
  }
  const storeRows = [...storeStats.values()].sort((a, b) => b.use - a.use || b.issue - a.issue || b.view - a.view);

  const salesAll = sales?.ready ? summarizeSales(sales.events) : [];
  const salesThisMonth = sales?.ready ? summarizeSales(sales.events.filter((e) => monthKST(e.createdAt) === thisMonth)) : [];

  const anyCountFailed = [
    couponTotal,
    couponPublic,
    couponExpired,
    couponHidden,
    storeTotal,
    storePublic,
    memberTotal,
    memberNew,
    issue7,
    use7,
  ].some((v) => v === null);

  return (
    <>
      <PageHeader title="대시보드" description={`${today} 기준입니다. 데모용 쿠폰과 매장은 집계에서 제외합니다.`} />

      <div className="mt-5 flex flex-col gap-6">
        {anyCountFailed && (
          <Notice tone="error">
            일부 숫자를 읽지 못했습니다. &ldquo;—&rdquo;로 표시된 칸은 0이 아니라 읽지 못한 값입니다. 잠시 후 새로 고쳐 주세요.
          </Notice>
        )}

        <StatGroup label="쿠폰" columns={4}>
          <StatTile
            label="전체"
            value={couponTotal}
            href="/admin/coupons"
            hint={couponBlockedByStore > 0 ? `매장이 비공개여서 보이지 않는 쿠폰 ${couponBlockedByStore}건 포함` : undefined}
          />
          <StatTile label="공개 중" value={couponPublic} href="/admin/coupons?status=public" hint="고객 화면에 보이는 쿠폰" />
          <StatTile label="만료" value={couponExpired} href="/admin/coupons?status=expired" />
          <StatTile label="비공개" value={couponHidden} href="/admin/coupons?status=hidden" hint="종료일 전, 공개하지 않은 쿠폰" />
        </StatGroup>

        <StatGroup label="매장 · 회원" columns={4}>
          <StatTile label="매장 전체" value={storeTotal} href="/admin/stores" />
          <StatTile label="공개 매장" value={storePublic} href="/admin/stores?status=public" />
          <StatTile label="회원 전체" value={memberTotal} href="/admin/members" />
          <StatTile label="최근 7일 가입" value={memberNew} />
        </StatGroup>

        <StatGroup label="쿠폰 이용" columns={6}>
          <StatTile label="최근 7일 발급" value={issue7} />
          <StatTile label="최근 7일 사용" value={use7} />
          <StatTile label="누적 조회" value={events ? viewCount : null} />
          <StatTile label="누적 발급" value={events ? issueCount : null} />
          <StatTile label="누적 사용" value={events ? useCount : null} />
          <StatTile
            label="재방문율"
            value={revisitRate}
            hint={revisitors !== null ? `가입 후 다시 로그인한 회원 ${revisitors.toLocaleString("ko-KR")}명` : undefined}
          />
        </StatGroup>

        <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
          <section className="min-w-0">
            <SectionHeading
              title="최근 등록 쿠폰"
              aside={
                <Link href="/admin/coupons" className="underline underline-offset-4 hover:text-foreground">
                  쿠폰 전체 보기
                </Link>
              }
            />
            <div className="mt-3">
              {recentCouponsRes.error ? (
                <Notice tone="error">최근 등록 쿠폰을 불러오지 못했습니다.</Notice>
              ) : (
                <TableWrap label="최근 등록 쿠폰" minWidth="34rem">
                  <thead>
                    <tr>
                      <Th>쿠폰명</Th>
                      <Th>매장</Th>
                      <Th>등록일</Th>
                      <Th>상태</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentCoupons.length === 0 && <EmptyRow colSpan={4}>등록된 쿠폰이 없습니다.</EmptyRow>}
                    {recentCoupons.map((c) => {
                      const s = couponStatus(c, today);
                      return (
                        <tr key={c.id}>
                          <Td className="max-w-[16rem] font-bold">
                            <Link href={`/admin/coupons/${c.id}/edit`} className="underline-offset-4 hover:underline">
                              {c.title}
                            </Link>
                          </Td>
                          <Td className="max-w-[12rem] text-muted">{c.stores?.name ?? "—"}</Td>
                          <Td className="num whitespace-nowrap font-normal!">{dateKST(c.created_at)}</Td>
                          <Td className="whitespace-nowrap">
                            <StatusBadge tone={s.tone}>{s.label}</StatusBadge>
                          </Td>
                        </tr>
                      );
                    })}
                  </tbody>
                </TableWrap>
              )}
            </div>
          </section>

          <section className="min-w-0">
            <SectionHeading
              title="최근 가입 회원"
              aside={
                <Link href="/admin/members" className="underline underline-offset-4 hover:text-foreground">
                  회원 전체 보기
                </Link>
              }
            />
            <div className="mt-3">
              {recentMembersRes.error ? (
                <Notice tone="error">최근 가입 회원을 불러오지 못했습니다.</Notice>
              ) : (
                <TableWrap label="최근 가입 회원" minWidth="16rem">
                  <thead>
                    <tr>
                      <Th>닉네임</Th>
                      <Th>가입일</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentMembers.length === 0 && <EmptyRow colSpan={2}>가입한 회원이 없습니다.</EmptyRow>}
                    {recentMembers.map((m) => (
                      <tr key={m.id}>
                        <Td className="max-w-[14rem]">{m.nickname}</Td>
                        <Td className="num whitespace-nowrap font-normal!">{dateKST(m.created_at)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
              )}
            </div>
          </section>
        </div>

        <section>
          <SectionHeading
            title="만료 임박 쿠폰"
            aside={`공개 중인 쿠폰 가운데 종료일이 ${EXPIRING_DAYS}일 이내 (${today} ~ ${soon})`}
          />
          <div className="mt-3">
            {expiringFailed ? (
              <Notice tone="error">만료 임박 쿠폰을 불러오지 못했습니다.</Notice>
            ) : (
              <>
                <TableWrap label="만료 임박 쿠폰" minWidth="30rem">
                  <thead>
                    <tr>
                      <Th>쿠폰명</Th>
                      <Th>매장</Th>
                      <Th>종료일</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {expiring.length === 0 && <EmptyRow colSpan={3}>{EXPIRING_DAYS}일 안에 끝나는 공개 쿠폰이 없습니다.</EmptyRow>}
                    {expiring.map((c) => (
                      <tr key={c.id}>
                        <Td className="max-w-[20rem] font-bold">
                          <Link href={`/admin/coupons/${c.id}/edit`} className="underline-offset-4 hover:underline">
                            {c.title}
                          </Link>
                        </Td>
                        <Td className="max-w-[14rem] text-muted">{c.stores?.name ?? "—"}</Td>
                        <Td className="num whitespace-nowrap font-normal!">{c.valid_to}</Td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
                {expiringTotal > expiring.length && (
                  <p className="mt-2 text-label text-muted">
                    종료일이 빠른 {expiring.length}건만 표시했습니다(전체 {expiringTotal}건).{" "}
                    <Link href="/admin/coupons?status=public&sort=ending" className="underline underline-offset-4">
                      종료일 빠른순으로 보기
                    </Link>
                  </p>
                )}
              </>
            )}
          </div>
        </section>

        <section>
          <SectionHeading
            title="회원 분포"
            aside={withTravelDate !== null ? `여행 예정일을 등록한 회원 ${withTravelDate.toLocaleString("ko-KR")}명` : undefined}
          />
          <div className="mt-3 grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
            <CountList title="유입 경로" rows={sourceRows} label={(key) => key} />
            <CountList
              title="관심 업종"
              rows={categoryRows}
              label={(key) => CATEGORIES.find((x) => x.value === key)?.ko ?? key}
            />
            <CountList title="관심 지역" rows={areaRows} label={(key) => AREAS.find((x) => x.value === key)?.ko ?? key} />
            <CountList title="여행 예정월" rows={travelRows} label={(key) => key} />
          </div>
        </section>

        <section>
          <SectionHeading title="매장별 이용 현황" aside="누적 · 사용 많은 순" />
          <div className="mt-3">
            {!events ? (
              <Notice tone="error">쿠폰 이용 기록을 불러오지 못했습니다.</Notice>
            ) : (
              <TableWrap label="매장별 이용 현황" minWidth="32rem">
                <thead>
                  <tr>
                    <Th>매장</Th>
                    <Th align="right">조회</Th>
                    <Th align="right">발급</Th>
                    <Th align="right">사용</Th>
                    <Th align="right">사용률</Th>
                  </tr>
                </thead>
                <tbody>
                  {storeRows.length === 0 && <EmptyRow colSpan={5}>아직 이용 기록이 없습니다.</EmptyRow>}
                  {storeRows.map((s) => (
                    <tr key={s.id}>
                      <Td className="max-w-[18rem] font-bold">{s.name}</Td>
                      <NumTd>{s.view.toLocaleString("ko-KR")}</NumTd>
                      <NumTd>{s.issue.toLocaleString("ko-KR")}</NumTd>
                      <NumTd>{s.use.toLocaleString("ko-KR")}</NumTd>
                      <NumTd strong>{s.issue ? `${Math.round((s.use / s.issue) * 1000) / 10}%` : "—"}</NumTd>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </div>
        </section>

        <section>
          <SectionHeading title="쿠폰 사용 매출 (매장별)" />
          <p className="mt-2 text-caption text-muted">
            매장에서 쿠폰을 사용 처리할 때 입력한 결제 금액(할인 전)으로 집계합니다. 금액을 입력하지 않은 사용은 건수에만 포함됩니다.
          </p>
          <div className="mt-3 flex flex-col gap-4">
            {!sales ? (
              <Notice tone="error">매출 기록을 불러오지 못했습니다.</Notice>
            ) : !sales.ready ? (
              <Notice tone="info">
                금액 기록은 db/apply/apply-sales-community.sql 을 Supabase의 SQL Editor에서 실행하면 시작됩니다.
              </Notice>
            ) : (
              <>
                <SalesTable title={`이번 달 (${thisMonth})`} rows={salesThisMonth} />
                <SalesTable title="누적" rows={salesAll} />
              </>
            )}
          </div>
        </section>
      </div>
    </>
  );
}

// 이름과 건수 두 칸짜리 작은 목록. rows 가 null 이면 읽지 못한 것이다.
function CountList({
  title,
  rows,
  label,
}: {
  title: string;
  rows: [string, number][] | null;
  label: (key: string) => string;
}) {
  return (
    <div className="min-w-0">
      <h3 className="border-b border-rule pb-1.5 text-label font-bold text-muted">{title}</h3>
      {rows === null ? (
        <p className="py-2 text-caption text-primary" role="alert">
          읽지 못했습니다
        </p>
      ) : rows.length === 0 ? (
        <p className="py-2 text-caption text-muted">기록이 없습니다</p>
      ) : (
        <ul className="text-caption">
          {rows.map(([key, count]) => (
            <li key={key} className="flex items-baseline justify-between gap-3 border-b border-border py-1.5">
              <span className="min-w-0">{label(key)}</span>
              <span className="num font-normal!">{count.toLocaleString("ko-KR")}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

function SalesTable({ title, rows }: { title: string; rows: StoreSales[] }) {
  const total = rows.reduce(
    (a, r) => ({ uses: a.uses + r.uses, bill: a.bill + r.bill, discount: a.discount + r.discount, paid: a.paid + r.paid }),
    { uses: 0, bill: 0, discount: 0, paid: 0 }
  );
  return (
    <div>
      <h3 className="text-label font-bold text-muted">{title}</h3>
      <div className="mt-1.5">
        <TableWrap label={`매장별 매출 ${title}`} minWidth="40rem">
          <thead>
            <tr>
              <Th>매장</Th>
              <Th align="right">사용 건수</Th>
              <Th align="right">결제 금액 합계 (할인 전)</Th>
              <Th align="right">할인 합계</Th>
              <Th align="right">실결제 합계</Th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <EmptyRow colSpan={5}>기록이 없습니다.</EmptyRow>}
            {rows.map((r) => (
              <tr key={r.storeId}>
                <Td className="max-w-[18rem] font-bold">{r.storeName || "—"}</Td>
                <NumTd>
                  {r.uses.toLocaleString("ko-KR")}
                  {r.usesWithAmount < r.uses && <span className="ml-1 text-label text-muted">(금액 입력 {r.usesWithAmount})</span>}
                </NumTd>
                <NumTd>{won(r.bill)}</NumTd>
                <NumTd>-{won(r.discount)}</NumTd>
                <NumTd strong>{won(r.paid)}</NumTd>
              </tr>
            ))}
            {rows.length > 1 && (
              <tr className="bg-background-alt">
                <Td className="font-bold">합계</Td>
                <NumTd strong>{total.uses.toLocaleString("ko-KR")}</NumTd>
                <NumTd strong>{won(total.bill)}</NumTd>
                <NumTd strong>-{won(total.discount)}</NumTd>
                <NumTd strong>{won(total.paid)}</NumTd>
              </tr>
            )}
          </tbody>
        </TableWrap>
      </div>
    </div>
  );
}
