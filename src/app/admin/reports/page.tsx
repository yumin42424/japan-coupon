import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdminPage } from "@/lib/admin";
import { fetchAllRows } from "@/lib/fetch-all";
import { reportsReady } from "@/lib/community";
import { groupReports, REPORT_REASONS, type ReportRow } from "@/lib/community-rules";
import { formatDateTimeKST } from "@/lib/date";
import { PageHeader } from "@/components/admin/page-header";
import { FilterBar } from "@/components/admin/filter-bar";
import { Pagination } from "@/components/admin/pagination";
import { Notice } from "@/components/admin/notice";
import { StatusBadge } from "@/components/admin/status-badge";
import { EmptyRow, NumTd, RowActions, TableWrap, Td, Th, rowLinkClass } from "@/components/admin/data-table";
import {
  ADMIN_PAGE_SIZE,
  first,
  keywordOf,
  noticeFor,
  oneOf,
  pageCount,
  pageOf,
  returnQuery,
  type NoticeEntry,
  type RawParams,
} from "../_lib/list";
import { ConfirmButtonForm } from "./confirm-button";
import { deleteReported, dismissReports } from "./actions";

// 신고 사유의 한국어 이름(값은 community-rules 의 REPORT_REASONS 와 같다).
const REASON_KO: Record<string, string> = {
  spam: "스팸·광고",
  inappropriate: "부적절한 내용",
  personal_info: "개인정보 노출",
  other: "기타",
};

type PostTarget = { id: string; title: string; body: string; created_at: string; users: { nickname: string } | null };
type CommentTarget = { id: string; body: string; post_id: string; created_at: string; users: { nickname: string } | null };

const BASE = "/admin/reports";
const TYPES = ["post", "comment"] as const;
const SORTS = ["count", "latest"] as const;

const NOTICES: Record<string, NoticeEntry> = {
  deleted: { tone: "success", text: "신고된 글을 삭제하고 신고를 정리했습니다." },
  delete_failed: { tone: "error", text: "삭제하지 못했습니다. 잠시 후 다시 시도해 주세요." },
  dismissed: { tone: "success", text: "신고를 정리했습니다. 글은 그대로 남아 있습니다." },
  dismiss_failed: { tone: "error", text: "신고를 정리하지 못했습니다. 잠시 후 다시 시도해 주세요." },
};

// 커뮤니티 신고 처리. 신고는 대상(글·댓글)별로 묶어서 보여 준다.
// 묶는 계산을 DB에서 할 수 없어, 신고를 모두 읽어 묶은 뒤 이 화면에서 조건·정렬·페이지를 나눈다.
export default async function AdminReportsPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  await requireAdminPage();
  const sp = await searchParams;

  if (!(await reportsReady())) {
    return (
      <>
        <PageHeader title="신고 관리" />
        <Notice tone="error" className="mt-5">
          신고 기능의 DB 설정이 아직 적용되지 않았습니다. db/apply/apply-post-reports.sql 을 Supabase의 SQL Editor에서 실행하면 사용할 수
          있습니다.
        </Notice>
      </>
    );
  }

  const keyword = keywordOf(sp.q);
  const type = oneOf(first(sp.type), TYPES);
  const reason = REPORT_REASONS.find((r) => r.value === first(sp.reason))?.value;
  const sort = oneOf(first(sp.sort), SORTS) ?? "count";
  const requestedPage = pageOf(sp.page);

  let rows: ReportRow[] = [];
  let loadFailed = false;
  try {
    rows = await fetchAllRows<ReportRow>("admin reports", (from, to) =>
      supabaseAdmin
        .from("post_reports")
        .select("target_type, target_id, reason, detail, created_at")
        .order("created_at", { ascending: false })
        .range(from, to)
    );
  } catch {
    loadFailed = true;
  }

  const needle = keyword.toLowerCase();
  // groupReports 는 신고가 많은 순(같으면 최근 순)으로 돌려준다.
  let groups = groupReports(rows).filter(
    (g) =>
      (!type || g.targetType === type) &&
      (!reason || (g.reasons[reason] ?? 0) > 0) &&
      (!needle || g.details.some((d) => d.toLowerCase().includes(needle)))
  );
  if (sort === "latest") groups = [...groups].sort((a, b) => b.latest.localeCompare(a.latest));

  const total = groups.length;
  const totalPages = pageCount(total);
  // 결과보다 뒤쪽 페이지를 요청하면 마지막 페이지를 보여 준다.
  const page = Math.min(requestedPage, totalPages);
  const visible = groups.slice((page - 1) * ADMIN_PAGE_SIZE, page * ADMIN_PAGE_SIZE);

  const postIds = visible.filter((g) => g.targetType === "post").map((g) => g.targetId);
  const commentIds = visible.filter((g) => g.targetType === "comment").map((g) => g.targetId);
  const [postsRes, commentsRes] = await Promise.all([
    postIds.length
      ? supabaseAdmin.from("posts").select("id, title, body, created_at, users(nickname)").in("id", postIds)
      : Promise.resolve({ data: [], error: null }),
    commentIds.length
      ? supabaseAdmin.from("post_comments").select("id, body, post_id, created_at, users(nickname)").in("id", commentIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  // 글을 읽지 못한 것을 "이미 삭제된 글"로 잘못 보여 주지 않도록 따로 구분한다.
  const postsFailed = !!postsRes.error;
  const commentsFailed = !!commentsRes.error;
  const postById = new Map(((postsRes.data ?? []) as unknown as PostTarget[]).map((p) => [p.id, p]));
  const commentById = new Map(((commentsRes.data ?? []) as unknown as CommentTarget[]).map((c) => [c.id, c]));

  const filters = { q: keyword, type, reason, sort: sort === "count" ? undefined : sort };
  const notice = noticeFor(sp.notice, NOTICES);
  const back = returnQuery({ ...filters, page });

  return (
    <>
      <PageHeader
        title="신고 관리"
        description="회원이 신고한 게시글과 댓글입니다. '삭제'는 글(댓글)과 사진을 지우고, '문제 없음'은 신고 기록만 지웁니다."
      />

      <div className="mt-5 flex flex-col gap-4">
        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

        <FilterBar
          action={BASE}
          q={keyword}
          searchLabel="신고 내용 검색"
          searchPlaceholder="신고자가 적은 상세 내용"
          resetHref={BASE}
          selects={[
            {
              name: "type",
              label: "구분",
              value: type ?? "",
              options: [
                { value: "", label: "전체" },
                { value: "post", label: "게시글" },
                { value: "comment", label: "댓글" },
              ],
            },
            {
              name: "reason",
              label: "사유",
              value: reason ?? "",
              options: [{ value: "", label: "전체" }, ...REPORT_REASONS.map((r) => ({ value: r.value, label: REASON_KO[r.value] }))],
            },
            {
              name: "sort",
              label: "정렬",
              value: sort,
              options: [
                { value: "count", label: "신고 많은 순" },
                { value: "latest", label: "최근 신고순" },
              ],
            },
          ]}
        />

        {loadFailed && <Notice tone="error">신고 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</Notice>}
        {!loadFailed && (postsFailed || commentsFailed) && (
          <Notice tone="error">신고된 글의 내용을 읽지 못했습니다. 내용을 확인할 수 있을 때 처리해 주세요.</Notice>
        )}

        {!loadFailed && (
          <>
            <TableWrap label="신고 목록" minWidth="60rem">
              <thead>
                <tr>
                  <Th>구분</Th>
                  <Th>신고된 내용</Th>
                  <Th>사유</Th>
                  <Th align="right">신고 수</Th>
                  <Th>최근 신고</Th>
                  <Th align="right">관리</Th>
                </tr>
              </thead>
              <tbody>
                {visible.length === 0 && (
                  <EmptyRow colSpan={6}>{keyword || type || reason ? "조건에 맞는 신고가 없습니다." : "처리할 신고가 없습니다."}</EmptyRow>
                )}
                {visible.map((g) => {
                  const post = g.targetType === "post" ? postById.get(g.targetId) : undefined;
                  const comment = g.targetType === "comment" ? commentById.get(g.targetId) : undefined;
                  const unread = g.targetType === "post" ? postsFailed : commentsFailed;
                  const gone = !unread && !post && !comment;
                  const href = post ? `/board/${post.id}` : comment ? `/board/${comment.post_id}` : null;
                  return (
                    <tr key={`${g.targetType}:${g.targetId}`}>
                      <Td className="whitespace-nowrap">
                        <StatusBadge tone="plain">{g.targetType === "post" ? "게시글" : "댓글"}</StatusBadge>
                      </Td>
                      <Td className="max-w-[28rem]">
                        {unread ? (
                          <p className="text-muted">(내용을 읽지 못했습니다)</p>
                        ) : gone ? (
                          <p className="text-muted">(이미 삭제된 글입니다)</p>
                        ) : (
                          <>
                            {post && <p className="font-bold">{post.title}</p>}
                            <p className="line-clamp-4 whitespace-pre-wrap">{post ? post.body : comment?.body}</p>
                            <p className="mt-1 text-label text-muted">작성자: {(post ?? comment)?.users?.nickname ?? "—"}</p>
                          </>
                        )}
                        {g.details.length > 0 && (
                          <ul className="mt-2 border-l-2 border-border pl-2 text-label text-muted">
                            {g.details.slice(0, 5).map((d, i) => (
                              <li key={i} className="line-clamp-2">
                                {d}
                              </li>
                            ))}
                          </ul>
                        )}
                      </Td>
                      <Td className="max-w-[12rem] text-muted">
                        {REPORT_REASONS.filter((r) => g.reasons[r.value])
                          .map((r) => `${REASON_KO[r.value]} ${g.reasons[r.value]}`)
                          .join(", ")}
                      </Td>
                      <NumTd strong>{g.count}</NumTd>
                      <Td className="num whitespace-nowrap font-normal!">{formatDateTimeKST(g.latest)}</Td>
                      <Td align="right">
                        <RowActions>
                          {href && (
                            <Link href={href} target="_blank" rel="noopener" className={rowLinkClass}>
                              원문
                            </Link>
                          )}
                          {!unread && (
                            <ConfirmButtonForm
                              action={dismissReports.bind(null, g.targetType, g.targetId, back)}
                              label={gone ? "신고 정리" : "문제 없음"}
                            />
                          )}
                          {!unread && !gone && (
                            <ConfirmButtonForm
                              action={deleteReported.bind(null, g.targetType, g.targetId, back)}
                              message={
                                g.targetType === "post"
                                  ? "이 게시글을 삭제할까요?\n댓글과 사진도 함께 삭제되며 되돌릴 수 없습니다."
                                  : "이 댓글을 삭제할까요?\n삭제하면 되돌릴 수 없습니다."
                              }
                              label="삭제"
                              danger
                            />
                          )}
                        </RowActions>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </TableWrap>

            <Pagination basePath={BASE} params={filters} page={page} totalPages={totalPages} total={total} />
          </>
        )}
      </div>
    </>
  );
}
