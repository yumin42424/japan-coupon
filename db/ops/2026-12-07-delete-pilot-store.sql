-- 2026-12-07 시범 운영 데이터 삭제 — 되돌릴 수 없음
--
-- 지우는 것 (이것만):
--   · 매장 「【テスト】시범피부과」 1곳            (id 332f629b-974a-4b11-aefc-552ffc4ba4a1)
--   · 그 매장의 쿠폰 「お会計10%OFF」 1장         (id 83d05b05-e6af-463b-bc97-0e214ac1c220)
--   · 그 쿠폰의 열람·GET·사용·즐겨찾기 기록 (대시보드 숫자, 매출 ₩50,000, 인기 지역 집계가 여기서 나옴)
--   · 그 쿠폰 사용으로 준 포인트 기록 1건 (10포인트)
--   · 그 매장의 직원 연결 (이미 해제했지만 남아 있으면 같이)
-- 지우지 않는 것: 회원 계정, 다른 매장·쿠폰·기록·포인트 전부.
--
-- 안전장치 — 아래 중 하나라도 다르면 아무것도 지우지 않고 오류로 멈춘다(전체가 한 번에 처리되거나, 하나도 안 되거나).
--   · 매장 이름이 정확히 「【テスト】시범피부과」이고 비공개 상태
--   · 그 매장의 쿠폰이 시범 쿠폰 1장뿐
--   · 그 쿠폰을 GET·사용한 회원이 1명뿐, GET 1건·사용 1건 (시범 중 실제 손님이 받았다면 멈춤)
--   · 그 쿠폰의 포인트 기록이 사용한 그 회원의 10포인트 1건뿐
--   · 그 매장의 리뷰 0건
-- 이미 지운 뒤 다시 실행하면 아무것도 하지 않고 결과 표만 보여 준다.
--
-- 실행: Supabase Dashboard > SQL Editor > 새 쿼리 탭에 이 파일 내용만 붙여 넣고 Run.
--       맨 아래 결과 표 4줄이 모두 ok = true 이면 끝. 빨간 오류가 나오면 아무것도 지워지지 않은 것이니 오류 문구를 알려 주세요.

do $$
declare
  v_store  constant uuid := '332f629b-974a-4b11-aefc-552ffc4ba4a1';
  v_coupon constant uuid := '83d05b05-e6af-463b-bc97-0e214ac1c220';
  v_name    text;
  v_active  boolean;
  v_coupons integer;
  v_buyers  integer;
  v_issues  integer;
  v_uses    integer;
  v_points  integer;
  v_sum     integer;
  v_reviews integer;
begin
  select name, is_active into v_name, v_active from public.stores where id = v_store;
  if not found then
    raise notice '시범 매장이 이미 없습니다. 지울 것이 없습니다.';
    return;
  end if;
  if v_name is distinct from '【テスト】시범피부과' then
    raise exception '매장 이름이 시범 매장과 다릅니다(%). 아무것도 지우지 않았습니다.', v_name;
  end if;
  if v_active then
    raise exception '매장이 공개 상태입니다. 관리자 화면에서 비공개로 바꾼 뒤 다시 실행하세요. 아무것도 지우지 않았습니다.';
  end if;

  select count(*) into v_coupons from public.coupons where store_id = v_store;
  if v_coupons <> 1 or not exists (select 1 from public.coupons where id = v_coupon and store_id = v_store) then
    raise exception '매장의 쿠폰이 시범 쿠폰 1장이 아닙니다(%장). 아무것도 지우지 않았습니다.', v_coupons;
  end if;

  select count(distinct user_id) filter (where event_type in ('issue', 'use')),
         count(*) filter (where event_type = 'issue'),
         count(*) filter (where event_type = 'use')
    into v_buyers, v_issues, v_uses
    from public.coupon_events where coupon_id = v_coupon;
  if v_buyers <> 1 or v_issues <> 1 or v_uses <> 1 then
    raise exception '시범 쿠폰의 기록이 예상과 다릅니다(받은 회원 %명, GET %건, 사용 %건). 실제 손님 기록일 수 있어 아무것도 지우지 않았습니다.', v_buyers, v_issues, v_uses;
  end if;

  select count(*), coalesce(sum(points), 0) into v_points, v_sum from public.point_events where coupon_id = v_coupon;
  if v_points <> 1 or v_sum <> 10 or exists (
    select 1 from public.point_events p
     where p.coupon_id = v_coupon
       and p.user_id not in (select e.user_id from public.coupon_events e where e.coupon_id = v_coupon and e.event_type = 'use')
  ) then
    raise exception '시범 쿠폰의 포인트 기록이 예상과 다릅니다(%건, 합계 %점). 아무것도 지우지 않았습니다.', v_points, v_sum;
  end if;

  select count(*) into v_reviews from public.reviews where store_id = v_store;
  if v_reviews <> 0 then
    raise exception '시범 매장에 리뷰가 %건 있습니다. 아무것도 지우지 않았습니다.', v_reviews;
  end if;

  delete from public.point_events  where coupon_id = v_coupon;
  delete from public.coupon_events where coupon_id = v_coupon;
  delete from public.store_staff   where store_id  = v_store;
  delete from public.coupons       where id        = v_coupon;
  delete from public.stores        where id        = v_store;
  raise notice '시범 데이터를 삭제했습니다.';
end $$;

select '시범 매장이 없다' as check_name,
       not exists (select 1 from public.stores where id = '332f629b-974a-4b11-aefc-552ffc4ba4a1') as ok
union all
select '시범 쿠폰이 없다',
       not exists (select 1 from public.coupons where id = '83d05b05-e6af-463b-bc97-0e214ac1c220')
union all
select '시범 쿠폰의 열람·GET·사용 기록이 없다',
       not exists (select 1 from public.coupon_events where coupon_id = '83d05b05-e6af-463b-bc97-0e214ac1c220')
union all
select '시범 쿠폰의 포인트 기록이 없다',
       not exists (select 1 from public.point_events where coupon_id = '83d05b05-e6af-463b-bc97-0e214ac1c220');
