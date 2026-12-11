import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdminPage } from "@/lib/admin";
import { PageHeader, SectionHeading } from "@/components/admin/page-header";
import { FilterBar } from "@/components/admin/filter-bar";
import { Pagination } from "@/components/admin/pagination";
import { Notice } from "@/components/admin/notice";
import { EmptyRow, RowActions, TableWrap, Td, Th } from "@/components/admin/data-table";
import {
  first,
  keywordOf,
  likeExact,
  listHref,
  noticeFor,
  oneOf,
  pageCount,
  pageOf,
  rangeOf,
  returnQuery,
  type NoticeEntry,
  type RawParams,
} from "../_lib/list";
import { dateKST } from "../_lib/time";
import { StaffForm } from "./staff-form";
import { InviteForm } from "./invite-form";
import { DeleteStaffButton } from "./delete-staff-button";

type StaffLink = { user_id: string; store_id: string; created_at: string };
type StaffUser = { id: string; nickname: string; email: string | null };

const BASE = "/admin/staff";
const SORTS = ["new", "old"] as const;
// 회원 검색으로 한 번에 찾아 오는 최대 인원(닉네임·이메일 각각).
const MEMBER_MATCH_LIMIT = 60;

const NOTICES: Record<string, NoticeEntry> = {
  removed: { tone: "success", text: "직원의 매장 연결을 해제했습니다. 회원 계정은 그대로입니다." },
  remove_failed: { tone: "error", text: "연결을 해제하지 못했습니다. 잠시 후 다시 시도해 주세요." },
};

export default async function AdminStaffPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  await requireAdminPage();
  const sp = await searchParams;

  const keyword = keywordOf(sp.q);
  const sort = oneOf(first(sp.sort), SORTS) ?? "new";
  const page = pageOf(sp.page);
  const { from, to } = rangeOf(page);

  const storesRes = await supabaseAdmin.from("stores").select("id, name, is_active").order("name");
  const stores = (storesRes.data ?? []) as { id: string; name: string; is_active: boolean }[];
  const storeOptions = stores.map((s) => ({ id: s.id, name: s.is_active ? s.name : `${s.name} (비공개)` }));
  const storeName = new Map(storeOptions.map((s) => [s.id, s.name]));
  // 목록에 있는 매장만 필터로 받는다.
  const storeId = stores.find((s) => s.id === first(sp.store))?.id;

  const filters = { q: keyword, store: storeId, sort: sort === "new" ? undefined : sort };

  // 회원 검색: 닉네임·이메일을 각각 따로 찾아(한 컬럼씩) 그 회원들의 연결만 남긴다.
  let memberIds: string[] | null = null;
  let memberSearchFailed = false;
  let memberSearchTruncated = false;
  if (keyword) {
    const pattern = likeExact(keyword);
    const [byNickname, byEmail] = await Promise.all([
      supabaseAdmin.from("users").select("id").ilike("nickname", pattern).limit(MEMBER_MATCH_LIMIT),
      supabaseAdmin.from("users").select("id").ilike("email", pattern).limit(MEMBER_MATCH_LIMIT),
    ]);
    if (byNickname.error || byEmail.error) memberSearchFailed = true;
    const nicknameIds = (byNickname.data ?? []).map((u) => u.id as string);
    const emailIds = (byEmail.data ?? []).map((u) => u.id as string);
    memberSearchTruncated = nicknameIds.length >= MEMBER_MATCH_LIMIT || emailIds.length >= MEMBER_MATCH_LIMIT;
    memberIds = [...new Set([...nicknameIds, ...emailIds])];
  }

  let query = supabaseAdmin.from("store_staff").select("user_id, store_id, created_at", { count: "exact" });
  if (storeId) query = query.eq("store_id", storeId);
  if (memberIds) query = memberIds.length > 0 ? query.in("user_id", memberIds) : query.is("user_id", null);
  query = query
    .order("created_at", { ascending: sort === "old" })
    .order("user_id", { ascending: true })
    .order("store_id", { ascending: true });

  const linksRes = memberSearchFailed ? null : await query.range(from, to);

  // 결과보다 뒤쪽 페이지를 요청한 경우(해제 직후, 손으로 고친 주소) 1페이지로 보낸다
  // (범위 초과 오류 PGRST103, 또는 건수와 딱 맞닿아 오류 없이 빈 목록이 온 경우).
  const pastEnd = !!linksRes && !linksRes.error && linksRes.count != null && page > pageCount(linksRes.count);
  if (page > 1 && (linksRes?.error?.code === "PGRST103" || pastEnd)) {
    redirect(listHref(BASE, { ...filters, notice: first(sp.notice) }));
  }

  // 테이블이 아직 없으면(마이그레이션 적용 전) 목록 대신 안내를 보여 준다.
  const tableMissing = linksRes?.error?.code === "PGRST205" || linksRes?.error?.code === "42P01";
  const loadFailed = !tableMissing && (memberSearchFailed || !!linksRes?.error || linksRes?.count == null || !!storesRes.error);
  const links = (tableMissing || loadFailed ? [] : (linksRes?.data ?? [])) as StaffLink[];
  const total = linksRes?.count ?? 0;

  // 임베드 조인 대신 ID로 따로 읽는다(store_staff 가 users 를 두 번 참조해서 조인 힌트가 필요해지는 것을 피한다).
  const userIds = [...new Set(links.map((l) => l.user_id))];
  const usersRes = userIds.length
    ? await supabaseAdmin.from("users").select("id, nickname, email").in("id", userIds)
    : { data: [] as StaffUser[], error: null };
  const userById = new Map(((usersRes.data ?? []) as StaffUser[]).map((u) => [u.id, u]));

  const notice = noticeFor(sp.notice, NOTICES);
  const back = returnQuery({ ...filters, page });

  return (
    <>
      <PageHeader
        title="직원 관리"
        description="회원을 매장 직원으로 연결하면, 그 회원은 매장용 화면(/staff)에서 자기 매장의 쿠폰만 사용 처리할 수 있습니다. 매장 한 곳에 최대 10명까지 연결할 수 있습니다."
      />

      <div className="mt-5 flex flex-col gap-4">
        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
        {tableMissing && (
          <Notice tone="error">
            직원 기능의 DB 설정이 아직 적용되지 않았습니다. db/apply/apply-store-staff.sql 을 Supabase의 SQL Editor에서 실행하면 사용할 수 있습니다.
          </Notice>
        )}
        {loadFailed && <Notice tone="error">직원 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</Notice>}
      </div>

      {!tableMissing && !storesRes.error && (
        <div className="mt-6 grid border border-border bg-card lg:grid-cols-2">
          <section className="p-4 sm:p-5">
            <h2 className="text-h3">초대 링크로 추가 (권장)</h2>
            <p className="mt-1 text-caption text-muted">
              매장을 골라 링크를 만든 뒤 매장 담당자에게 보내 주세요(48시간 유효). 담당자가 링크를 열어 가입 또는 로그인하면 그 매장의 직원으로 자동
              연결됩니다.
            </p>
            <InviteForm stores={storeOptions} />
          </section>
          <section className="border-t border-border p-4 sm:p-5 lg:border-l lg:border-t-0">
            <h2 className="text-h3">가입한 회원을 직접 추가</h2>
            <p className="mt-1 text-caption text-muted">
              이미 가입(로그인)한 회원을 이메일 주소나 닉네임으로 찾아 연결합니다. 닉네임은 정확히 일치해야 합니다.
            </p>
            <StaffForm stores={storeOptions} />
          </section>
        </div>
      )}

      {!tableMissing && (
        <section className="mt-8">
          <SectionHeading title="담당 매장별 직원" />
          <div className="mt-4 flex flex-col gap-4">
            <FilterBar
              action={BASE}
              q={keyword}
              searchLabel="회원 검색"
              searchPlaceholder="닉네임, 이메일"
              resetHref={BASE}
              selects={[
                {
                  name: "store",
                  label: "매장",
                  value: storeId ?? "",
                  options: [{ value: "", label: "전체" }, ...storeOptions.map((s) => ({ value: s.id, label: s.name }))],
                },
                {
                  name: "sort",
                  label: "정렬",
                  value: sort,
                  options: [
                    { value: "new", label: "최근 등록순" },
                    { value: "old", label: "오래된 등록순" },
                  ],
                },
              ]}
            />

            {memberSearchTruncated && !loadFailed && (
              <Notice tone="info">검색어에 맞는 회원이 많아 일부만 반영했습니다. 검색어를 더 자세히 입력해 주세요.</Notice>
            )}
            {usersRes.error && !loadFailed && (
              <Notice tone="error">회원 정보를 읽지 못해 닉네임과 이메일이 표시되지 않습니다. 잠시 후 다시 시도해 주세요.</Notice>
            )}

            {!loadFailed && (
              <>
                <TableWrap label="직원 목록" minWidth="44rem">
                  <thead>
                    <tr>
                      <Th>담당 매장</Th>
                      <Th>닉네임</Th>
                      <Th>이메일</Th>
                      <Th>등록일</Th>
                      <Th align="right">관리</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {links.length === 0 && (
                      <EmptyRow colSpan={5}>{keyword || storeId ? "조건에 맞는 직원이 없습니다." : "등록된 직원이 없습니다."}</EmptyRow>
                    )}
                    {links.map((l) => {
                      const user = userById.get(l.user_id);
                      // LINE 가입 회원은 실제 이메일 대신 임시 주소(…@line.local)가 들어 있어 화면에는 내지 않는다.
                      const email = user?.email && !user.email.endsWith("@line.local") ? user.email : null;
                      return (
                        <tr key={`${l.user_id}:${l.store_id}`}>
                          <Td className="max-w-[18rem] font-bold">{storeName.get(l.store_id) ?? "(알 수 없는 매장)"}</Td>
                          <Td className="max-w-[14rem]">{user?.nickname ?? "(알 수 없는 회원)"}</Td>
                          <Td className="max-w-[16rem] text-muted">{email ?? "—"}</Td>
                          <Td className="num whitespace-nowrap font-normal!">{dateKST(l.created_at)}</Td>
                          <Td align="right">
                            <RowActions>
                              <DeleteStaffButton userId={l.user_id} storeId={l.store_id} returnTo={back} />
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
        </section>
      )}
    </>
  );
}
