import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdminPage } from "@/lib/admin";
import { CATEGORIES, AREAS } from "@/lib/taxonomy";
import { PageHeader } from "@/components/admin/page-header";
import { FilterBar } from "@/components/admin/filter-bar";
import { Pagination } from "@/components/admin/pagination";
import { Notice } from "@/components/admin/notice";
import { StatusBadge } from "@/components/admin/status-badge";
import { EmptyRow, NumTd, RowActions, TableWrap, Td, Th, rowLinkClass } from "@/components/admin/data-table";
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
import { DeleteStoreButton } from "./delete-store-button";

type StoreRow = {
  id: string;
  name: string;
  category: string;
  area: string;
  line_available: boolean;
  is_active: boolean;
  is_demo: boolean;
};

const BASE = "/admin/stores";
const STATUSES = ["public", "hidden", "demo"] as const;
const SORTS = ["new", "name"] as const;

const NOTICES: Record<string, NoticeEntry> = {
  updated: { tone: "success", text: "매장을 저장했습니다." },
  deleted: { tone: "success", text: "매장을 삭제했습니다." },
  deactivated: {
    tone: "info",
    text: "쿠폰 이용 이력이나 후기가 있어 삭제하지 않고 비공개로 전환했습니다. 이력은 그대로 남아 있습니다.",
  },
  deactivated_unchecked: {
    tone: "info",
    text: "이용 이력을 확인하지 못해 삭제하지 않고 비공개로만 전환했습니다. 잠시 후 다시 삭제해 보세요.",
  },
  delete_failed: { tone: "error", text: "매장을 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요." },
};

export default async function AdminStoresPage({ searchParams }: { searchParams: Promise<RawParams> }) {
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

  const filters = { q: keyword, status, category, area, sort: sort === "new" ? undefined : sort };

  let query = supabaseAdmin
    .from("stores")
    .select("id, name, category, area, line_available, is_active, is_demo", { count: "exact" });

  if (status === "public") query = query.eq("is_active", true).eq("is_demo", false);
  else if (status === "hidden") query = query.eq("is_active", false).eq("is_demo", false);
  // 데모 매장은 표에서 공개 여부와 상관없이 "데모"로 표시되고 대시보드 집계에서도 빠지므로 따로 본다.
  else if (status === "demo") query = query.eq("is_demo", true);
  if (category) query = query.eq("category", category);
  if (area) query = query.eq("area", area);

  if (keyword && !safeKeyword) {
    // 기호만 입력된 경우 — 아무것도 일치하지 않는 것으로 처리한다(id 는 비어 있을 수 없으므로 결과가 0건이 된다).
    query = query.is("id", null);
  } else if (safeKeyword) {
    query = query.or(`name.ilike.%${safeKeyword}%,address.ilike.%${safeKeyword}%`);
  }

  query =
    sort === "name"
      ? query.order("name", { ascending: true }).order("id", { ascending: true })
      : query.order("created_at", { ascending: false }).order("id", { ascending: true });

  const { data, count, error } = await query.range(from, to);

  // 결과보다 뒤쪽 페이지를 요청한 경우(삭제 직후, 손으로 고친 주소) 1페이지로 보낸다.
  // 범위를 벗어나면 PostgREST가 오류(PGRST103)를 주고, 건수와 딱 맞닿은 페이지는 오류 없이 빈 목록을 준다 — 둘 다 여기서 걸러 낸다.
  if (page > 1 && (error?.code === "PGRST103" || (!error && count != null && page > pageCount(count)))) {
    redirect(listHref(BASE, { ...filters, notice: first(sp.notice) }));
  }

  const loadFailed = !!error || count == null;
  const stores = (loadFailed ? [] : (data ?? [])) as StoreRow[];
  const total = count ?? 0;

  // 이 페이지에 보이는 매장들의 쿠폰 수(읽지 못하면 "—"로 표시한다).
  const couponCounts = new Map<string, number>();
  let couponCountFailed = false;
  if (stores.length > 0) {
    const { data: couponRows, error: couponError } = await supabaseAdmin
      .from("coupons")
      .select("store_id")
      .in(
        "store_id",
        stores.map((s) => s.id)
      )
      .limit(1000);
    if (couponError || (couponRows?.length ?? 0) >= 1000) couponCountFailed = true;
    else for (const row of couponRows ?? []) couponCounts.set(row.store_id, (couponCounts.get(row.store_id) ?? 0) + 1);
  }

  const notice = noticeFor(sp.notice, NOTICES);
  const back = returnQuery({ ...filters, page });

  return (
    <>
      <PageHeader
        title="매장 관리"
        description="매장명 또는 주소로 찾고, 상태·업종·지역으로 좁혀 볼 수 있습니다."
        actions={
          <>
            <Link href={`${BASE}/import`} className="btn btn-outline btn-sm">
              일괄 등록
            </Link>
            <Link href={`${BASE}/new`} className="btn btn-primary btn-sm">
              매장 등록
            </Link>
          </>
        }
      />

      <div className="mt-5 flex flex-col gap-4">
        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

        <FilterBar
          action={BASE}
          q={keyword}
          searchPlaceholder="매장명, 주소"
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
                { value: "name", label: "매장명순" },
              ],
            },
          ]}
        />

        {loadFailed && <Notice tone="error">매장 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</Notice>}

        {!loadFailed && (
          <>
            <TableWrap label="매장 목록" minWidth="48rem">
              <thead>
                <tr>
                  <Th>매장명</Th>
                  <Th>업종</Th>
                  <Th>지역</Th>
                  <Th>일본어 응대</Th>
                  <Th align="right">쿠폰</Th>
                  <Th>상태</Th>
                  <Th align="right">관리</Th>
                </tr>
              </thead>
              <tbody>
                {stores.length === 0 && (
                  <EmptyRow colSpan={7}>
                    {keyword || status || category || area ? "조건에 맞는 매장이 없습니다." : "등록된 매장이 없습니다."}
                  </EmptyRow>
                )}
                {stores.map((store) => {
                  const c = CATEGORIES.find((x) => x.value === store.category);
                  const a = AREAS.find((x) => x.value === store.area);
                  return (
                    <tr key={store.id}>
                      <Td className="max-w-[20rem] font-bold">
                        <Link href={`${BASE}/${store.id}/edit`} className="underline-offset-4 hover:underline">
                          {store.name}
                        </Link>
                      </Td>
                      <Td className="whitespace-nowrap text-muted">{c?.ko ?? store.category}</Td>
                      <Td className="whitespace-nowrap text-muted">{a?.ko ?? store.area}</Td>
                      <Td className="whitespace-nowrap text-muted">{store.line_available ? "가능" : "—"}</Td>
                      <NumTd>{couponCountFailed ? "—" : (couponCounts.get(store.id) ?? 0)}</NumTd>
                      <Td className="whitespace-nowrap">
                        <span className="flex flex-wrap items-center gap-1">
                          {store.is_demo ? (
                            <StatusBadge tone="off">데모</StatusBadge>
                          ) : store.is_active ? (
                            <StatusBadge tone="live">공개 중</StatusBadge>
                          ) : (
                            <StatusBadge tone="plain">비공개</StatusBadge>
                          )}
                        </span>
                      </Td>
                      <Td align="right">
                        <RowActions>
                          <Link href={`${BASE}/${store.id}/edit`} className={rowLinkClass}>
                            수정
                          </Link>
                          <DeleteStoreButton storeId={store.id} returnTo={back} />
                        </RowActions>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </TableWrap>

            <Pagination basePath={BASE} params={filters} page={page} totalPages={pageCount(total)} total={total} unit="곳" />
          </>
        )}
      </div>
    </>
  );
}
