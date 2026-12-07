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
