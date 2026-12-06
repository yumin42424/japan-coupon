-- ============================================================================================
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
-- 매장 결제 금액 기록 + 커뮤니티(사진·좋아요·댓글) (additive, non-destructive)
-- 2026-12-06
--
-- HOW TO RUN: Supabase Dashboard > SQL Editor > New query (새 탭) > db/apply/apply-sales-community.sql 전체를 붙여넣고 Run 한 번.
--             (그 파일이 전제 조건을 먼저 검사하고, 이 파일의 내용을 실행하고, 결과 표를 보여 줍니다.)
--
-- What
--   ① coupons.discount_percent        쿠폰 할인율(%, 1~100, 비워 두면 할인율 없음)
--   ② coupon_events.bill_amount 등     매장에서 쿠폰을 쓸 때 입력한 결제 금액(할인 전·할인액·실제 결제액, 원)
--   ③ posts.photo_urls                 게시글 사진 주소(최대 4장)
--   ④ post_votes                       게시글 좋아요(1)/별로예요(-1). 한 사람이 한 글에 한 표
--   ⑤ post_comments                    게시글 댓글
--   ⑥ 게시판 카테고리 'boast'(旅の自慢) 허용 — posts.category에 값 제한(CHECK 또는 enum)이 있을 때만 손댄다
--
-- 안전성
--   · 기존 데이터를 지우거나 바꾸지 않습니다. 새 컬럼은 비어 있는 상태(null / 빈 배열)로 추가됩니다.
--   · 새 테이블은 RLS를 켜고 정책을 만들지 않으며, anon/authenticated 권한을 모두 회수합니다. 서버(service_role)만 읽고 씁니다.
--   · 회원·글이 삭제되면 그 회원의 표·댓글, 그 글의 표·댓글도 함께 지워집니다(ON DELETE CASCADE) — 탈퇴 시 파기 원칙과 같습니다.
--   · 여러 번 실행해도 안전합니다(if not exists / 이미 있으면 건너뜀).
--
-- 앱 호환성: 이 SQL을 적용하기 전에도 앱은 동작합니다(금액 입력은 받지만 저장은 금액 없이, 게시판은 글만 표시).
--           적용하면 금액 기록·매장별 매출·좋아요·댓글·사진이 켜집니다.

-- ① 쿠폰 할인율 -----------------------------------------------------------------------------------
alter table public.coupons add column if not exists discount_percent smallint;
do $m$
begin
  if not exists (
    select 1 from pg_constraint where conrelid = 'public.coupons'::regclass and conname = 'coupons_discount_percent_range'
  ) then
    alter table public.coupons add constraint coupons_discount_percent_range
      check (discount_percent is null or discount_percent between 1 and 100);
  end if;
end
$m$;

-- ② 사용 기록의 결제 금액 --------------------------------------------------------------------------
-- 금액은 "사용(use)" 기록에만, 세 값이 함께, 결제액 = 할인 전 금액 - 할인액 으로만 들어갈 수 있다.
alter table public.coupon_events add column if not exists bill_amount integer;
alter table public.coupon_events add column if not exists discount_amount integer;
alter table public.coupon_events add column if not exists paid_amount integer;
do $m$
begin
  if not exists (
    select 1 from pg_constraint where conrelid = 'public.coupon_events'::regclass and conname = 'coupon_events_amounts_valid'
  ) then
    alter table public.coupon_events add constraint coupon_events_amounts_valid check (
      (bill_amount is null and discount_amount is null and paid_amount is null)
      or (
        -- CHECK는 NULL이 섞이면 통과시키므로, 세 값이 모두 있다는 조건을 명시한다
        bill_amount is not null and discount_amount is not null and paid_amount is not null
        and event_type = 'use'
        and bill_amount between 1 and 100000000
        and discount_amount between 0 and bill_amount
        and paid_amount = bill_amount - discount_amount
      )
    );
  end if;
end
$m$;

-- ③ 게시글 사진 ------------------------------------------------------------------------------------
alter table public.posts add column if not exists photo_urls text[] not null default '{}';
do $m$
begin
  if not exists (
    select 1 from pg_constraint where conrelid = 'public.posts'::regclass and conname = 'posts_photo_urls_max'
  ) then
    alter table public.posts add constraint posts_photo_urls_max check (cardinality(photo_urls) <= 4);
  end if;
end
$m$;

-- ④ 좋아요 / 별로예요 -------------------------------------------------------------------------------
create table if not exists public.post_votes (
  post_id    uuid not null references public.posts(id) on delete cascade,
  user_id    uuid not null references public.users(id) on delete cascade,
  value      smallint not null check (value in (1, -1)),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists post_votes_user_id_idx on public.post_votes (user_id);

-- ⑤ 댓글 -------------------------------------------------------------------------------------------
create table if not exists public.post_comments (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.posts(id) on delete cascade,
  user_id    uuid not null references public.users(id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists post_comments_post_id_idx on public.post_comments (post_id, created_at);
create index if not exists post_comments_user_id_idx on public.post_comments (user_id);

alter table public.post_votes enable row level security;
alter table public.post_comments enable row level security;
revoke all on table public.post_votes from public, anon, authenticated;
revoke all on table public.post_comments from public, anon, authenticated;
grant select, insert, update, delete on table public.post_votes to service_role;
grant select, insert, update, delete on table public.post_comments to service_role;

comment on table public.post_votes is 'Board post likes (1) / dislikes (-1); one per member per post. Server-side access only.';
comment on table public.post_comments is 'Board post comments. Server-side access only.';

-- ⑥ 게시판 카테고리 'boast' -------------------------------------------------------------------------
-- posts.category의 값 제한이 enum이면 값을 추가하고, CHECK 제약이면 앱의 전체 목록으로 바꾼다.
-- 값 제한이 없으면 아무것도 하지 않는다(새로 제한을 만들지 않음).
do $m$
declare
  coltype oid;
  r record;
  replaced boolean := false;
begin
  select atttypid into coltype from pg_attribute where attrelid = 'public.posts'::regclass and attname = 'category' and not attisdropped;
  if exists (select 1 from pg_type where oid = coltype and typtype = 'e') then
    execute format('alter type %s add value if not exists %L', coltype::regtype, 'boast');
  end if;
  for r in
    select conname from pg_constraint
    where conrelid = 'public.posts'::regclass and contype = 'c'
      and conname <> 'posts_category_allowed'
      and pg_get_constraintdef(oid) ~* 'category'
  loop
    execute format('alter table public.posts drop constraint %I', r.conname);
    replaced := true;
  end loop;
  if replaced and not exists (
    select 1 from pg_constraint where conrelid = 'public.posts'::regclass and conname = 'posts_category_allowed'
  ) then
    alter table public.posts add constraint posts_category_allowed
      check (category in ('boast', 'first_time', 'gourmet', 'beauty', 'shopping', 'cafe', 'hotel', 'transit', 'other')) not valid;
  end if;
end
$m$;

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
