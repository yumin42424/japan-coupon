import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdminPage } from "@/lib/admin";
import { CATEGORIES, AREAS } from "@/lib/taxonomy";
import { PageHeader } from "@/components/admin/page-header";
import { FilterBar } from "@/components/admin/filter-bar";
import { Pagination } from "@/components/admin/pagination";
import { Notice } from "@/components/admin/notice";
import { EmptyRow, RowActions, TableWrap, Td, Th } from "@/components/admin/data-table";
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
import { DeleteLandingPageButton } from "./delete-landing-page-button";

type LandingPageRow = {
  id: string;
  slug: string;
  utm_source: string | null;
  utm_campaign: string | null;
  target_category: string | null;
  target_area: string | null;
};

const BASE = "/admin/landing-pages";
const SORTS = ["new", "slug"] as const;

const NOTICES: Record<string, NoticeEntry> = {
  deleted: { tone: "success", text: "랜딩 페이지를 삭제했습니다." },
  delete_failed: { tone: "error", text: "랜딩 페이지를 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요." },
};

export default async function AdminLandingPagesPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  await requireAdminPage();
  const sp = await searchParams;

  const keyword = keywordOf(sp.q);
  const safeKeyword = orKeyword(keyword);
  const category = CATEGORIES.find((c) => c.value === first(sp.category))?.value;
  const area = AREAS.find((a) => a.value === first(sp.area))?.value;
  const sort = oneOf(first(sp.sort), SORTS) ?? "new";
  const page = pageOf(sp.page);
  const { from, to } = rangeOf(page);

  const filters = { q: keyword, category, area, sort: sort === "new" ? undefined : sort };

  let query = supabaseAdmin
    .from("landing_pages")
    .select("id, slug, utm_source, utm_campaign, target_category, target_area", { count: "exact" });

  if (category) query = query.eq("target_category", category);
  if (area) query = query.eq("target_area", area);

  if (keyword && !safeKeyword) {
    // 기호만 입력된 경우 — 아무것도 일치하지 않는 것으로 처리한다(id 는 비어 있을 수 없으므로 결과가 0건이 된다).
    query = query.is("id", null);
  } else if (safeKeyword) {
    query = query.or(
      `slug.ilike.%${safeKeyword}%,utm_source.ilike.%${safeKeyword}%,utm_campaign.ilike.%${safeKeyword}%`
    );
  }

  query =
    sort === "slug"
      ? query.order("slug", { ascending: true }).order("id", { ascending: true })
      : query.order("created_at", { ascending: false }).order("id", { ascending: true });

  const { data, count, error } = await query.range(from, to);

  // 결과보다 뒤쪽 페이지를 요청한 경우(삭제 직후, 손으로 고친 주소) 1페이지로 보낸다.
  // 범위를 벗어나면 PostgREST가 오류(PGRST103)를 주고, 건수와 딱 맞닿은 페이지는 오류 없이 빈 목록을 준다 — 둘 다 여기서 걸러 낸다.
  if (page > 1 && (error?.code === "PGRST103" || (!error && count != null && page > pageCount(count)))) {
    redirect(listHref(BASE, { ...filters, notice: first(sp.notice) }));
  }

  const loadFailed = !!error || count == null;
  const landingPages = (loadFailed ? [] : (data ?? [])) as LandingPageRow[];
  const total = count ?? 0;
  const notice = noticeFor(sp.notice, NOTICES);
  const back = returnQuery({ ...filters, page });

  return (
    <>
      <PageHeader
        title="랜딩 페이지 관리"
        description="광고마다 전용 페이지(/lp/주소이름)를 만듭니다. utm_source 를 적어 두면, 그 페이지에서 가입한 회원이 대시보드의 유입 경로에 그 값으로 집계됩니다."
        actions={
          <Link href={`${BASE}/new`} className="btn btn-primary btn-sm">
            랜딩 페이지 등록
          </Link>
        }
      />

      <div className="mt-5 flex flex-col gap-4">
        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

        <FilterBar
          action={BASE}
          q={keyword}
          searchPlaceholder="주소 이름, utm_source, utm_campaign"
          resetHref={BASE}
          selects={[
            {
              name: "category",
              label: "대상 업종",
              value: category ?? "",
              options: [{ value: "", label: "전체" }, ...CATEGORIES.map((c) => ({ value: c.value, label: c.ko }))],
            },
            {
              name: "area",
              label: "대상 지역",
              value: area ?? "",
              options: [{ value: "", label: "전체" }, ...AREAS.map((a) => ({ value: a.value, label: a.ko }))],
            },
            {
              name: "sort",
              label: "정렬",
              value: sort,
              options: [
                { value: "new", label: "최근 등록순" },
                { value: "slug", label: "주소 이름순" },
              ],
            },
          ]}
        />

        {loadFailed && <Notice tone="error">랜딩 페이지 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</Notice>}

        {!loadFailed && (
          <>
            <TableWrap label="랜딩 페이지 목록" minWidth="46rem">
              <thead>
                <tr>
                  <Th>주소</Th>
                  <Th>utm_source</Th>
                  <Th>utm_campaign</Th>
                  <Th>대상 업종</Th>
                  <Th>대상 지역</Th>
                  <Th align="right">관리</Th>
                </tr>
              </thead>
              <tbody>
                {landingPages.length === 0 && (
                  <EmptyRow colSpan={6}>
                    {keyword || category || area ? "조건에 맞는 랜딩 페이지가 없습니다." : "등록된 랜딩 페이지가 없습니다."}
                  </EmptyRow>
                )}
                {landingPages.map((lp) => {
                  const c = CATEGORIES.find((x) => x.value === lp.target_category);
                  const a = AREAS.find((x) => x.value === lp.target_area);
                  return (
                    <tr key={lp.id}>
                      <Td className="font-bold">
                        <Link
                          href={`/lp/${lp.slug}`}
                          target="_blank"
                          rel="noopener"
                          className="font-mono underline underline-offset-4 hover:text-primary"
                          title="새 창에서 페이지 열기"
                        >
                          /lp/{lp.slug}
                        </Link>
                      </Td>
                      <Td className="font-mono text-muted">{lp.utm_source ?? "—"}</Td>
                      <Td className="font-mono text-muted">{lp.utm_campaign ?? "—"}</Td>
                      <Td className="whitespace-nowrap text-muted">{c ? c.ko : "전체"}</Td>
                      <Td className="whitespace-nowrap text-muted">{a ? a.ko : "전체"}</Td>
                      <Td align="right">
                        <RowActions>
                          <DeleteLandingPageButton id={lp.id} returnTo={back} />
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
