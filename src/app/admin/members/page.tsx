import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdminPage } from "@/lib/admin";
import { AREAS } from "@/lib/taxonomy";
import { PageHeader } from "@/components/admin/page-header";
import { FilterBar } from "@/components/admin/filter-bar";
import { Pagination } from "@/components/admin/pagination";
import { Notice } from "@/components/admin/notice";
import { EmptyRow, TableWrap, Td, Th } from "@/components/admin/data-table";
import { first, keywordOf, likeExact, listHref, oneOf, pageCount, pageOf, rangeOf, type RawParams } from "../_lib/list";
import { dateKST } from "../_lib/time";

type MemberRow = { id: string; nickname: string; email: string | null; created_at: string };

const BASE = "/admin/members";
const FIELDS = ["nickname", "email"] as const;
const LOGINS = ["line", "email", "google"] as const;
const SORTS = ["new", "old"] as const;

// 회원 목록(읽기 전용). 수정·삭제·내보내기는 두지 않는다.
// 로그인 방식은 따로 저장된 값이 없어서, LINE 연동 ID와 비밀번호가 있는지로 구분한다(둘 다 없으면 Google 가입으로 본다).
export default async function AdminMembersPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  await requireAdminPage();
  const sp = await searchParams;

  const keyword = keywordOf(sp.q);
  const field = oneOf(first(sp.field), FIELDS) ?? "nickname";
  const login = oneOf(first(sp.login), LOGINS);
  const sort = oneOf(first(sp.sort), SORTS) ?? "new";
  const page = pageOf(sp.page);
  const { from, to } = rangeOf(page);

  const filters = {
    q: keyword,
    field: field === "nickname" ? undefined : field,
    login,
    sort: sort === "new" ? undefined : sort,
  };

  let query = supabaseAdmin.from("users").select("id, nickname, email, created_at", { count: "exact" });
  if (keyword) query = query.ilike(field, likeExact(keyword));
  // 화면에 내지 않는 LINE 임시 주소(…@line.local)는 이메일 검색에도 걸리지 않게 한다.
  if (keyword && field === "email") query = query.not("email", "ilike", "%@line.local");
  if (login === "line") query = query.not("line_user_id", "is", null);
  else if (login === "email") query = query.not("password_hash", "is", null);
  else if (login === "google") query = query.is("line_user_id", null).is("password_hash", null);
  query = query.order("created_at", { ascending: sort === "old" }).order("id", { ascending: true });

  const { data, count, error } = await query.range(from, to);

  // 결과보다 뒤쪽 페이지를 요청한 경우 1페이지로 보낸다(범위 초과 오류 PGRST103, 또는 건수와 딱 맞닿아 빈 목록이 온 경우).
  if (page > 1 && (error?.code === "PGRST103" || (!error && count != null && page > pageCount(count)))) {
    redirect(listHref(BASE, filters));
  }

  const loadFailed = !!error || count == null;
  const members = (loadFailed ? [] : (data ?? [])) as MemberRow[];
  const total = count ?? 0;
  const ids = members.map((m) => m.id);

  // 이 페이지 회원들의 로그인 방식·관심 지역. 비밀번호 해시나 LINE ID 값 자체는 읽지 않고, "있는지"만 ID로 확인한다.
  const lineIds = new Set<string>();
  const passwordIds = new Set<string>();
  const areasByUser = new Map<string, string[]>();
  let loginFailed = false;
  let areasFailed = false;
  if (ids.length > 0) {
    const [lineRes, passwordRes, areasRes] = await Promise.all([
      supabaseAdmin.from("users").select("id").in("id", ids).not("line_user_id", "is", null),
      supabaseAdmin.from("users").select("id").in("id", ids).not("password_hash", "is", null),
      supabaseAdmin.from("user_interest_areas").select("user_id, area").in("user_id", ids).limit(1000),
    ]);
    if (lineRes.error || passwordRes.error) loginFailed = true;
    for (const row of lineRes.data ?? []) lineIds.add(row.id as string);
    for (const row of passwordRes.data ?? []) passwordIds.add(row.id as string);
    if (areasRes.error) areasFailed = true;
    for (const row of areasRes.data ?? []) {
      const label = AREAS.find((a) => a.value === row.area)?.ko ?? String(row.area);
      areasByUser.set(row.user_id, [...(areasByUser.get(row.user_id) ?? []), label]);
    }
  }

  const loginLabel = (id: string) => {
    if (loginFailed) return "—";
    const methods = [lineIds.has(id) ? "LINE" : null, passwordIds.has(id) ? "이메일" : null].filter(Boolean);
    return methods.length > 0 ? methods.join(", ") : "Google";
  };

  return (
    <>
      <PageHeader
        title="회원"
        description="가입한 회원을 조회하는 화면입니다. 여기서는 회원 정보를 수정하거나 삭제할 수 없습니다."
      />

      <div className="mt-5 flex flex-col gap-4">
        <FilterBar
          action={BASE}
          q={keyword}
          searchPlaceholder="닉네임 또는 이메일의 일부"
          resetHref={BASE}
          selects={[
            {
              name: "field",
              label: "검색 대상",
              value: field,
              options: [
                { value: "nickname", label: "닉네임" },
                { value: "email", label: "이메일" },
              ],
            },
            {
              name: "login",
              label: "로그인 방식",
              value: login ?? "",
              options: [
                { value: "", label: "전체" },
                { value: "line", label: "LINE" },
                { value: "email", label: "이메일" },
                { value: "google", label: "Google" },
              ],
            },
            {
              name: "sort",
              label: "정렬",
              value: sort,
              options: [
                { value: "new", label: "최근 가입순" },
                { value: "old", label: "오래된 가입순" },
              ],
            },
          ]}
        />

        {loadFailed && <Notice tone="error">회원 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</Notice>}
        {!loadFailed && loginFailed && (
          <Notice tone="error">로그인 방식을 읽지 못해 표시하지 않았습니다. 잠시 후 다시 시도해 주세요.</Notice>
        )}
        {!loadFailed && areasFailed && (
          <Notice tone="error">관심 지역을 읽지 못해 표시하지 않았습니다. 잠시 후 다시 시도해 주세요.</Notice>
        )}

        {!loadFailed && (
          <>
            <TableWrap label="회원 목록" minWidth="48rem">
              <thead>
                <tr>
                  <Th>닉네임</Th>
                  <Th>이메일</Th>
                  <Th>로그인 방식</Th>
                  <Th>관심 지역</Th>
                  <Th>가입일</Th>
                </tr>
              </thead>
              <tbody>
                {members.length === 0 && (
                  <EmptyRow colSpan={5}>{keyword || login ? "조건에 맞는 회원이 없습니다." : "가입한 회원이 없습니다."}</EmptyRow>
                )}
                {members.map((m) => {
                  // LINE 가입 회원은 실제 이메일 대신 임시 주소(…@line.local)가 들어 있어 화면에는 내지 않는다.
                  const email = m.email && !m.email.endsWith("@line.local") ? m.email : null;
                  const areas = areasByUser.get(m.id) ?? [];
                  return (
                    <tr key={m.id}>
                      <Td className="max-w-[14rem] font-bold">{m.nickname}</Td>
                      <Td className="max-w-[18rem] text-muted">{email ?? "—"}</Td>
                      <Td className="whitespace-nowrap text-muted">{loginLabel(m.id)}</Td>
                      <Td className="max-w-[16rem] text-muted">{areasFailed ? "—" : areas.length > 0 ? areas.join(", ") : "—"}</Td>
                      <Td className="num whitespace-nowrap font-normal!">{dateKST(m.created_at)}</Td>
                    </tr>
                  );
                })}
              </tbody>
            </TableWrap>

            <Pagination basePath={BASE} params={filters} page={page} totalPages={pageCount(total)} total={total} unit="명" />
          </>
        )}

        <p className="text-label text-muted">
          로그인 방식은 LINE 연동 여부와 비밀번호 설정 여부로 구분해 표시합니다(둘 다 없으면 Google). LINE으로만 가입한 회원은 이메일이
          없어 &ldquo;—&rdquo;로 표시됩니다.
        </p>
      </div>
    </>
  );
}
