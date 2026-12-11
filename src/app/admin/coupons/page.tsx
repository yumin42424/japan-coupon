import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdminPage } from "@/lib/admin";
import { CATEGORIES, AREAS } from "@/lib/taxonomy";
import { addDaysKST, todayKST } from "@/lib/date";
import { PageHeader } from "@/components/admin/page-header";
import { FilterBar } from "@/components/admin/filter-bar";
import { Pagination } from "@/components/admin/pagination";
import { Notice } from "@/components/admin/notice";
import { StatusBadge } from "@/components/admin/status-badge";
import { EmptyRow, RowActions, TableWrap, Td, Th, rowLinkClass } from "@/components/admin/data-table";
import {
  first,
  keywordOf,
  listHref,
  noticeFor,
  oneOf,
  orKeyword,
  pageCount,
  pageOf,
  rangeOf,
  returnQuery,
  type NoticeEntry,
  type RawParams,
} from "../_lib/list";
import { couponStatus } from "../_lib/coupon-status";
import { DeleteCouponButton } from "./delete-coupon-button";

type CouponRow = {
  id: string;
  title: string;
  discount_info: string | null;
  valid_from: string;
  valid_to: string;
  is_active: boolean;
  is_demo: boolean;
  stores: { name: string; category: string; area: string; is_active: boolean; is_demo: boolean } | null;
};

const BASE = "/admin/coupons";
const STATUSES = ["public", "hidden", "expired", "demo"] as const;
const SORTS = ["new", "ending", "title"] as const;

const NOTICES: Record<string, NoticeEntry> = {
  updated: { tone: "success", text: "쿠폰을 저장했습니다." },
  deleted: { tone: "success", text: "쿠폰을 삭제했습니다." },
  deactivated: {
    tone: "info",
    text: "회원이 받았거나 사용한 이력이 있어 삭제하지 않고 비공개로 전환했습니다. 이력은 그대로 남아 있습니다.",
  },
  deactivated_unchecked: {
    tone: "info",
    text: "이용 이력을 확인하지 못해 삭제하지 않고 비공개로만 전환했습니다. 잠시 후 다시 삭제해 보세요.",
  },
  delete_failed: { tone: "error", text: "쿠폰을 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요." },
};

export default async function AdminCouponsPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  await requireAdminPage();
  const sp = await searchParams;

  const keyword = keywordOf(sp.q);
  const safeKeyword = orKeyword(keyword);
  const status = oneOf(first(sp.status), STATUSES);
  const category = CATEGORIES.find((c) => c.value === first(sp.category))?.value;
  const area = AREAS.find((a) => a.value === first(sp.area))?.value;
  const sort = oneOf(first(sp.sort), SORTS) ?? "new";
  const page = pageOf(sp.page);
  const { from, to } = rangeOf(page);
  const today = todayKST();
  const soon = addDaysKST(7);

  const filters = { q: keyword, status, category, area, sort: sort === "new" ? undefined : sort };

  // 매장 조건(공개 여부·업종·지역)으로 거를 때만 매장이 있는 쿠폰으로 좁힌다(!inner).
  // 조건이 없을 때는 매장 정보를 읽지 못한 쿠폰도 목록에서 빠지지 않게 한다.
  const storeJoin = status === "public" || category || area ? "stores!inner" : "stores";
  let query = supabaseAdmin
    .from("coupons")
    .select(`id, title, discount_info, valid_from, valid_to, is_active, is_demo, ${storeJoin}(name, category, area, is_active, is_demo)`, {
      count: "exact",
    });

  if (status === "public") {
    query = query
      .eq("is_active", true)
      .eq("is_demo", false)
      .eq("stores.is_active", true)
      .eq("stores.is_demo", false)
      .gte("valid_to", today);
  } else if (status === "hidden") {
    query = query.eq("is_demo", false).eq("is_active", false).gte("valid_to", today);
  } else if (status === "expired") {
    query = query.eq("is_demo", false).lt("valid_to", today);
  } else if (status === "demo") {
    // 데모 쿠폰은 표에서 기간·공개 여부와 상관없이 "데모"로 표시되고 대시보드 집계에서도 빠진다.
    // 그래서 위의 만료·비공개에는 넣지 않고 여기서 따로 본다.
    query = query.eq("is_demo", true);
  }
  if (category) query = query.eq("stores.category", category);
  if (area) query = query.eq("stores.area", area);

  let searchFailed = false;
  if (keyword && !safeKeyword) {
    // 기호만 입력된 경우 — 아무것도 일치하지 않는 것으로 처리한다(id 는 비어 있을 수 없으므로 결과가 0건이 된다).
    query = query.is("id", null);
  } else if (safeKeyword) {
    // 매장명으로도 찾을 수 있게, 이름이 맞는 매장을 먼저 찾아 store_id 조건으로 바꾼다
    // (PostgREST의 or 는 같은 테이블 컬럼끼리만 묶을 수 있다. 공개 쿠폰 목록과 같은 방식).
    const { data: matchedStores, error: storeError } = await supabaseAdmin
      .from("stores")
      .select("id")
      .ilike("name", `%${safeKeyword}%`)
      .limit(100);
    if (storeError) searchFailed = true;
    const storeIds = (matchedStores ?? []).map((s) => s.id as string);
    const orParts = [`title.ilike.%${safeKeyword}%`];
    if (storeIds.length > 0) orParts.push(`store_id.in.(${storeIds.join(",")})`);
    query = query.or(orParts.join(","));
  }

  if (sort === "ending") query = query.order("valid_to", { ascending: true }).order("created_at", { ascending: false });
  else if (sort === "title") query = query.order("title", { ascending: true }).order("created_at", { ascending: false });
  else query = query.order("created_at", { ascending: false });
  // 같은 값이 여러 건일 때 페이지 사이에서 순서가 바뀌지 않게 마지막 기준을 하나 더 둔다.
  query = query.order("id", { ascending: true });

  const { data, count, error } = await query.range(from, to);

  // 결과보다 뒤쪽 페이지를 요청한 경우(삭제 직후, 손으로 고친 주소) 1페이지로 보낸다.
  // 범위를 벗어나면 PostgREST가 오류(PGRST103)를 주고, 건수와 딱 맞닿은 페이지는 오류 없이 빈 목록을 준다 — 둘 다 여기서 걸러 낸다.
  if (page > 1 && (error?.code === "PGRST103" || (!error && count != null && page > pageCount(count)))) {
    redirect(listHref(BASE, { ...filters, notice: first(sp.notice) }));
  }

  const loadFailed = !!error || count == null;
  const coupons = (loadFailed ? [] : (data ?? [])) as unknown as CouponRow[];
  const total = count ?? 0;
  const notice = noticeFor(sp.notice, NOTICES);
  const back = returnQuery({ ...filters, page });

  return (
    <>
      <PageHeader
        title="쿠폰 관리"
        description="쿠폰명 또는 매장명으로 찾고, 상태·업종·지역으로 좁혀 볼 수 있습니다."
        actions={
          <Link href={`${BASE}/new`} className="btn btn-primary btn-sm">
            쿠폰 등록
          </Link>
        }
      />

      <div className="mt-5 flex flex-col gap-4">
        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

        <FilterBar
          action={BASE}
          q={keyword}
          searchPlaceholder="쿠폰명, 매장명"
          resetHref={BASE}
          selects={[
            {
              name: "status",
              label: "상태",
              value: status ?? "",
              options: [
                { value: "", label: "전체" },
                { value: "public", label: "공개 중" },
                { value: "hidden", label: "비공개" },
                { value: "expired", label: "만료" },
                { value: "demo", label: "데모" },
              ],
            },
            {
              name: "category",
              label: "업종",
              value: category ?? "",
              options: [{ value: "", label: "전체" }, ...CATEGORIES.map((c) => ({ value: c.value, label: c.ko }))],
            },
            {
              name: "area",
              label: "지역",
              value: area ?? "",
              options: [{ value: "", label: "전체" }, ...AREAS.map((a) => ({ value: a.value, label: a.ko }))],
            },
            {
              name: "sort",
              label: "정렬",
              value: sort,
              options: [
                { value: "new", label: "최근 등록순" },
                { value: "ending", label: "종료일 빠른순" },
                { value: "title", label: "쿠폰명순" },
              ],
            },
          ]}
        />

        {loadFailed && <Notice tone="error">쿠폰 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</Notice>}
        {searchFailed && !loadFailed && (
          <Notice tone="error">매장명 검색에 실패해 쿠폰명으로만 찾았습니다. 잠시 후 다시 검색해 주세요.</Notice>
        )}

        {!loadFailed && (
          <>
            <TableWrap label="쿠폰 목록" minWidth="52rem">
              <thead>
                <tr>
                  <Th>쿠폰명</Th>
                  <Th>매장</Th>
                  <Th>할인 내용</Th>
                  <Th>이용 기간</Th>
                  <Th>상태</Th>
                  <Th align="right">관리</Th>
                </tr>
              </thead>
              <tbody>
                {coupons.length === 0 && (
                  <EmptyRow colSpan={6}>
                    {keyword || status || category || area ? "조건에 맞는 쿠폰이 없습니다." : "등록된 쿠폰이 없습니다."}
                  </EmptyRow>
                )}
                {coupons.map((coupon) => {
                  const s = couponStatus(coupon, today);
                  const endingSoon = s.tone === "live" && coupon.valid_to <= soon;
                  return (
                    <tr key={coupon.id}>
                      <Td className="max-w-[18rem] font-bold">
                        <Link href={`${BASE}/${coupon.id}/edit`} className="underline-offset-4 hover:underline">
                          {coupon.title}
                        </Link>
                      </Td>
                      <Td className="max-w-[14rem] text-muted">{coupon.stores?.name ?? "—"}</Td>
                      <Td className="max-w-[14rem] text-muted">{coupon.discount_info ?? "—"}</Td>
                      <Td className="num whitespace-nowrap font-normal!">
                        {coupon.valid_from} ~ {coupon.valid_to}
                      </Td>
                      <Td className="whitespace-nowrap">
                        <span className="flex flex-wrap items-center gap-1">
                          <StatusBadge tone={s.tone}>{s.label}</StatusBadge>
                          {endingSoon && <StatusBadge tone="warn">만료 임박</StatusBadge>}
                        </span>
                      </Td>
                      <Td align="right">
                        <RowActions>
                          <Link href={`${BASE}/${coupon.id}/edit`} className={rowLinkClass}>
                            수정
                          </Link>
                          <DeleteCouponButton couponId={coupon.id} returnTo={back} />
                        </RowActions>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </TableWrap>

            <Pagination basePath={BASE} params={filters} page={page} totalPages={pageCount(total)} total={total} />
          </>
        )}
      </div>
    </>
  );
}
