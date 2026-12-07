-- ============================================================================================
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
-- 커뮤니티 신고 (additive, non-destructive)
-- 2026-12-07
--
-- HOW TO RUN: Supabase Dashboard > SQL Editor > New query (새 탭) > db/apply/apply-post-reports.sql 전체를 붙여넣고 Run 한 번.
--
-- What: post_reports — 회원이 게시글·댓글을 신고한 기록. 한 사람이 같은 글(댓글)을 한 번만 신고할 수 있다.
--   · 새 테이블 하나만 만든다. 기존 테이블·데이터는 건드리지 않는다.
--   · 신고한 회원이 탈퇴하면 그 신고도 지워진다(ON DELETE CASCADE).
--     신고 대상(글·댓글)은 종류가 둘이라 FK를 걸지 않고, 대상을 지울 때 앱이 신고도 함께 지운다.
--   · RLS 를 켜고 정책을 만들지 않으며 anon/authenticated 권한을 모두 회수한다. 서버(service_role)만 읽고 쓴다.
--   · 여러 번 실행해도 안전하다(if not exists).
--
-- 앱 호환성: 이 테이블이 없는 동안 게시판의 「通報」 버튼과 관리자 신고 화면은 숨겨지고, 나머지는 그대로 동작한다.

create table if not exists public.post_reports (
  id          uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('post', 'comment')),
  target_id   uuid not null,
  reporter_id uuid not null references public.users(id) on delete cascade,
  reason      text not null check (reason in ('spam', 'inappropriate', 'personal_info', 'other')),
  detail      text check (detail is null or char_length(detail) <= 500),
  created_at  timestamptz not null default now(),
  unique (target_type, target_id, reporter_id)
);
create index if not exists post_reports_target_idx on public.post_reports (target_type, target_id);
create index if not exists post_reports_created_at_idx on public.post_reports (created_at desc);

alter table public.post_reports enable row level security;
revoke all on table public.post_reports from public, anon, authenticated;
grant select, insert, update, delete on table public.post_reports to service_role;

comment on table public.post_reports is 'Member reports on board posts and comments (one per member per target). Server-side access only.';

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
