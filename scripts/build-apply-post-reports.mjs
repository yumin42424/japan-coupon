// db/apply/apply-post-reports.sql 을 만든다: ① 전제 조건 검사 ② 마이그레이션 원본 그대로 ③ 결과 표.
//   node scripts/build-apply-post-reports.mjs
// 마이그레이션 원본이 바뀌면 다시 만들어야 한다(DB 테스트가 "저장된 파일 = 새로 만든 결과"를 확인한다).
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8").replace(/\r\n/g, "\n");

export function buildPostReportsApply() {
  const migration = read("db/migrations/20261207_post_reports.sql").trimEnd();
  return `-- ============================================================================================
-- K-Coupon Japan — 커뮤니티 신고 테이블 설치 (한 번에 실행)   [자동 생성 파일 — 직접 고치지 마세요]
-- 사용법: Supabase Dashboard > SQL Editor > New query(새 탭) > 이 파일 전체를 붙여넣고 Run 한 번.
--
-- 결과 1) 맨 아래에 표가 나오고 모든 행의 ok 가 true  → 설치 완료.
-- 결과 2) 빨간 오류 "STOP - prerequisites missing, nothing was changed: ..."  → 아무것도 바뀌지 않았습니다.
--         그 문구 전체를 개발자에게 보여 주세요.
-- 한 번의 트랜잭션이라 중간에 실패하면 전부 취소되고, 여러 번 실행해도 안전합니다. 기존 데이터는 지우거나 바꾸지 않습니다.
-- 만드는 방법: node scripts/build-apply-post-reports.mjs
-- ============================================================================================

-- ① 전제 조건 검사 — 하나라도 틀리면 여기서 예외가 나서 아래 ②는 실행되지 않습니다
do $guard$
declare
  bad text;
begin
  select string_agg(q.check_name, '; ' order by q.ord) into bad
  from (
    select 10 as ord, 'users: id uuid' as check_name,
           exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'users' and column_name = 'id' and data_type = 'uuid') as ok
    union all
    select 20, 'roles anon, authenticated, service_role exist',
           (select count(*) = 3 from pg_roles where rolname in ('anon', 'authenticated', 'service_role'))
  ) q
  where not q.ok;
  if bad is not null then
    raise exception 'STOP - prerequisites missing, nothing was changed: %', bad;
  end if;
end
$guard$;

-- ② 마이그레이션 (db/migrations/20261207_post_reports.sql 그대로)
${migration}

-- ③ 결과 — 모든 행의 ok 가 true 여야 합니다
select * from (
  select 10 as ord, 'post_reports exists with RLS on' as item,
         exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
                  where n.nspname = 'public' and c.relname = 'post_reports' and c.relkind = 'r' and c.relrowsecurity) as ok
  union all
  select 20, 'one report per member per target (unique)',
         exists (select 1 from pg_constraint where conrelid = 'public.post_reports'::regclass and contype = 'u')
  union all
  select 30, 'anon/authenticated have no access',
         not has_table_privilege('anon', 'public.post_reports', 'select') and not has_table_privilege('authenticated', 'public.post_reports', 'select')
         and not has_table_privilege('anon', 'public.post_reports', 'insert') and not has_table_privilege('authenticated', 'public.post_reports', 'insert')
  union all
  select 40, 'server (service_role) can read/write',
         has_table_privilege('service_role', 'public.post_reports', 'insert') and has_table_privilege('service_role', 'public.post_reports', 'delete')
) r order by ord;
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeFileSync(join(root, "db/apply/apply-post-reports.sql"), buildPostReportsApply());
  console.log("wrote db/apply/apply-post-reports.sql");
}
