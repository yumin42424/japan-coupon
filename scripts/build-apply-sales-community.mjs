// db/apply/apply-sales-community.sql 을 만든다: ① 전제 조건 검사 ② 마이그레이션 원본 그대로 ③ 결과 표.
//   node scripts/build-apply-sales-community.mjs
// 마이그레이션 원본이 바뀌면 다시 만들어야 한다(DB 테스트가 "저장된 파일 = 새로 만든 결과"를 확인한다).
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8").replace(/\r\n/g, "\n");

export function buildSalesCommunityApply() {
  const migration = read("db/migrations/20261206_sales_and_community.sql").trimEnd();
  return `-- ============================================================================================
-- K-Coupon Japan — 결제 금액 기록 + 커뮤니티(사진·좋아요·댓글) 설치 (한 번에 실행)   [자동 생성 파일 — 직접 고치지 마세요]
-- 사용법: Supabase Dashboard > SQL Editor > New query(새 탭) > 이 파일 전체를 붙여넣고 Run 한 번.
--
-- 결과 1) 맨 아래에 표가 나오고 모든 행의 ok 가 true  → 설치 완료.
-- 결과 2) 빨간 오류 "STOP - prerequisites missing, nothing was changed: ..."  → 아무것도 바뀌지 않았습니다.
--         그 문구 전체를 개발자에게 보여 주세요.
-- 한 번의 트랜잭션이라 중간에 실패하면 전부 취소되고, 여러 번 실행해도 안전합니다. 기존 데이터는 지우거나 바꾸지 않습니다.
-- 만드는 방법: node scripts/build-apply-sales-community.mjs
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
    select 20, 'coupons: id uuid',
           exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'coupons' and column_name = 'id' and data_type = 'uuid')
    union all
    select 30, 'coupon_events: event_type text',
           exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'coupon_events' and column_name = 'event_type' and data_type = 'text')
    union all
    select 40, 'posts: id uuid, user_id uuid, category',
           (select count(*) = 3 from information_schema.columns
             where table_schema = 'public' and table_name = 'posts'
               and ((column_name in ('id', 'user_id') and data_type = 'uuid') or column_name = 'category'))
    union all
    select 50, 'roles anon, authenticated, service_role exist',
           (select count(*) = 3 from pg_roles where rolname in ('anon', 'authenticated', 'service_role'))
  ) q
  where not q.ok;
  if bad is not null then
    raise exception 'STOP - prerequisites missing, nothing was changed: %', bad;
  end if;
end
$guard$;

-- ② 마이그레이션 (db/migrations/20261206_sales_and_community.sql 그대로)
${migration}

-- ③ 결과 — 모든 행의 ok 가 true 여야 합니다
select * from (
  select 10 as ord, 'coupons.discount_percent (1~100)' as item,
         exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'coupons' and column_name = 'discount_percent')
         and exists (select 1 from pg_constraint where conrelid = 'public.coupons'::regclass and conname = 'coupons_discount_percent_range') as ok
  union all
  select 20, 'coupon_events: bill_amount, discount_amount, paid_amount + check',
         (select count(*) = 3 from information_schema.columns where table_schema = 'public' and table_name = 'coupon_events'
            and column_name in ('bill_amount', 'discount_amount', 'paid_amount'))
         and exists (select 1 from pg_constraint where conrelid = 'public.coupon_events'::regclass and conname = 'coupon_events_amounts_valid')
  union all
  select 30, 'posts.photo_urls (max 4)',
         exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'posts' and column_name = 'photo_urls')
         and exists (select 1 from pg_constraint where conrelid = 'public.posts'::regclass and conname = 'posts_photo_urls_max')
  union all
  select 40, 'post_votes, post_comments: RLS on',
         (select count(*) = 2 and bool_and(c.relrowsecurity) from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' and c.relname in ('post_votes', 'post_comments'))
  union all
  select 50, 'post_votes, post_comments: anon/authenticated have no access',
         not has_table_privilege('anon', 'public.post_votes', 'select') and not has_table_privilege('authenticated', 'public.post_votes', 'select')
         and not has_table_privilege('anon', 'public.post_comments', 'select') and not has_table_privilege('authenticated', 'public.post_comments', 'select')
         and not has_table_privilege('anon', 'public.post_comments', 'insert') and not has_table_privilege('authenticated', 'public.post_votes', 'insert')
  union all
  select 60, 'post_votes, post_comments: server (service_role) can read/write',
         has_table_privilege('service_role', 'public.post_votes', 'insert') and has_table_privilege('service_role', 'public.post_comments', 'insert')
  union all
  select 70, 'posts.category accepts ''boast'' (no value limit, or the limit includes it)',
         not exists (select 1 from pg_constraint where conrelid = 'public.posts'::regclass and contype = 'c'
                       and pg_get_constraintdef(oid) ~* 'category' and pg_get_constraintdef(oid) !~ 'boast')
         and (not exists (select 1 from pg_attribute a join pg_type t on t.oid = a.atttypid
                           where a.attrelid = 'public.posts'::regclass and a.attname = 'category' and t.typtype = 'e')
              or exists (select 1 from pg_attribute a join pg_enum e on e.enumtypid = a.atttypid
                           where a.attrelid = 'public.posts'::regclass and a.attname = 'category' and e.enumlabel = 'boast'))
) r order by ord;
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeFileSync(join(root, "db/apply/apply-sales-community.sql"), buildSalesCommunityApply());
  console.log("wrote db/apply/apply-sales-community.sql");
}
