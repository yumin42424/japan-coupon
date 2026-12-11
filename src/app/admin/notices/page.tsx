import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdminPage } from "@/lib/admin";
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
import { dateKST, nowIso } from "../_lib/time";
import { DeleteNoticeButton } from "./delete-notice-button";

type NoticeRow = {
  id: string;
  title: string;
  published_at: string;
};

const BASE = "/admin/notices";
const STATUSES = ["published", "scheduled"] as const;
const SORTS = ["new", "old"] as const;

const NOTICES: Record<string, NoticeEntry> = {
  updated: { tone: "success", text: "공지를 저장했습니다." },
  deleted: { tone: "success", text: "공지를 삭제했습니다." },
  delete_failed: { tone: "error", text: "공지를 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요." },
};

export default async function AdminNoticesPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  await requireAdminPage();
  const sp = await searchParams;

  const keyword = keywordOf(sp.q);
  const safeKeyword = orKeyword(keyword);
  const status = oneOf(first(sp.status), STATUSES);
  const sort = oneOf(first(sp.sort), SORTS) ?? "new";
  const page = pageOf(sp.page);
  const { from, to } = rangeOf(page);
  // 고객 화면(/notices)은 게시일이 지금보다 앞선 공지만 보여 준다. 같은 기준으로 상태를 나눈다.
  const now = nowIso();
  const nowMs = new Date(now).getTime();

  const filters = { q: keyword, status, sort: sort === "new" ? undefined : sort };

  let query = supabaseAdmin.from("notices").select("id, title, published_at", { count: "exact" });
  if (status === "published") query = query.lte("published_at", now);
  else if (status === "scheduled") query = query.gt("published_at", now);

  if (keyword && !safeKeyword) {
    // 기호만 입력된 경우 — 아무것도 일치하지 않는 것으로 처리한다(id 는 비어 있을 수 없으므로 결과가 0건이 된다).
    query = query.is("id", null);
  } else if (safeKeyword) {
    query = query.or(`title.ilike.%${safeKeyword}%,body.ilike.%${safeKeyword}%`);
  }

  query = query.order("published_at", { ascending: sort === "old" }).order("id", { ascending: true });

  const { data, count, error } = await query.range(from, to);

  // 결과보다 뒤쪽 페이지를 요청한 경우(삭제 직후, 손으로 고친 주소) 1페이지로 보낸다.
  // 범위를 벗어나면 PostgREST가 오류(PGRST103)를 주고, 건수와 딱 맞닿은 페이지는 오류 없이 빈 목록을 준다 — 둘 다 여기서 걸러 낸다.
  if (page > 1 && (error?.code === "PGRST103" || (!error && count != null && page > pageCount(count)))) {
    redirect(listHref(BASE, { ...filters, notice: first(sp.notice) }));
  }

  const loadFailed = !!error || count == null;
  const notices = (loadFailed ? [] : (data ?? [])) as NoticeRow[];
  const total = count ?? 0;
  const notice = noticeFor(sp.notice, NOTICES);
  const back = returnQuery({ ...filters, page });

  return (
    <>
      <PageHeader
        title="공지 관리"
        description="고객 화면의 공지 목록에 나가는 글입니다. 제목 또는 본문으로 찾을 수 있습니다."
        actions={
          <Link href={`${BASE}/new`} className="btn btn-primary btn-sm">
            공지 등록
          </Link>
        }
      />

      <div className="mt-5 flex flex-col gap-4">
        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

        <FilterBar
          action={BASE}
          q={keyword}
          searchPlaceholder="제목, 본문"
          resetHref={BASE}
          selects={[
            {
              name: "status",
              label: "상태",
              value: status ?? "",
              options: [
                { value: "", label: "전체" },
                { value: "published", label: "게시됨" },
                { value: "scheduled", label: "게시 전" },
              ],
            },
            {
              name: "sort",
              label: "정렬",
              value: sort,
              options: [
                { value: "new", label: "게시일 최신순" },
                { value: "old", label: "게시일 오래된순" },
              ],
            },
          ]}
        />

        {loadFailed && <Notice tone="error">공지 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</Notice>}

        {!loadFailed && (
          <>
            <TableWrap label="공지 목록" minWidth="36rem">
              <thead>
                <tr>
                  <Th>제목</Th>
                  <Th>게시일</Th>
                  <Th>상태</Th>
                  <Th align="right">관리</Th>
                </tr>
              </thead>
              <tbody>
                {notices.length === 0 && (
                  <EmptyRow colSpan={4}>{keyword || status ? "조건에 맞는 공지가 없습니다." : "등록된 공지가 없습니다."}</EmptyRow>
                )}
                {notices.map((n) => {
                  const published = new Date(n.published_at).getTime() <= nowMs;
                  return (
                    <tr key={n.id}>
                      <Td className="font-bold">
                        <Link href={`${BASE}/${n.id}/edit`} className="underline-offset-4 hover:underline">
                          {n.title}
                        </Link>
                      </Td>
                      <Td className="num whitespace-nowrap font-normal!">{dateKST(n.published_at)}</Td>
                      <Td className="whitespace-nowrap">
                        {published ? <StatusBadge tone="live">게시됨</StatusBadge> : <StatusBadge tone="plain">게시 전</StatusBadge>}
                      </Td>
                      <Td align="right">
                        <RowActions>
                          {published && (
                            <Link href={`/notices/${n.id}`} target="_blank" rel="noopener" className={rowLinkClass}>
                              보기
                            </Link>
                          )}
                          <Link href={`${BASE}/${n.id}/edit`} className={rowLinkClass}>
                            수정
                          </Link>
                          <DeleteNoticeButton noticeId={n.id} returnTo={back} />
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
