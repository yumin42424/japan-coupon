"use server";

import * as Sentry from "@sentry/nextjs";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdminUser } from "@/lib/admin";
import { canRedeemForStore, isOwnCoupon, type RedeemActor } from "@/lib/redeem-access";
import { getRedeemActor } from "@/lib/staff";
import { todayKST, isBeforeStart } from "@/lib/date";
import { extractCouponCode } from "@/lib/coupon-code";
import { POINTS_PER_USE } from "@/lib/point-policy";
import { computeRedemptionAmounts, type RedemptionAmounts } from "@/lib/redemption";
import { getCouponDiscountPercent, insertUseEvent } from "@/lib/sales";

export type RedeemState = {
  step: "input" | "found" | "used" | "invalid" | "expired" | "not_started" | "unavailable" | "forbidden" | "own" | "done";
  // step이 "not_started"일 때 이용 시작일(YYYY-MM-DD)
  validFrom?: string;
  issueEventId?: string;
  couponId?: string;
  userId?: string;
  reissueKey?: string;
  storeName?: string;
  couponTitle?: string;
  nickname?: string;
  // 쿠폰 할인율(%). 있으면 결제 금액 입력이 필수
  discountPercent?: number | null;
  // "found"로 되돌아왔을 때 금액 입력 오류
  amountError?: "amount_required" | "amount_invalid";
  // "done"일 때 기록한 금액(원). 금액을 입력하지 않은 경우 없음
  billAmount?: number;
  discountAmount?: number;
  paidAmount?: number;
  // "done"일 때 실제로 적립된 포인트. 적립이 실패했으면 0(화면이 적립됐다고 말하지 않게 한다)
  pointsAwarded?: number;
};

type IssueRow = {
  id: string;
  coupon_id: string;
  user_id: string | null;
  reissue_key: string;
  coupons: { title: string; store_id: string | null; valid_from: string | null; valid_to: string; is_active: boolean; stores: { name: string; is_active: boolean } | null } | null;
};

let warnedMissingAmountColumns = false;
function warnMissingAmountColumns() {
  if (warnedMissingAmountColumns) return;
  warnedMissingAmountColumns = true;
  Sentry.captureMessage(
    "coupon_events amount columns are missing: redemptions are recorded without the bill amount. Apply db/apply/apply-sales-community.sql.",
    { level: "warning", tags: { area: "redeem" } }
  );
}

let warnedMissingAuditColumn = false;
function warnMissingAuditColumn() {
  if (warnedMissingAuditColumn) return;
  warnedMissingAuditColumn = true;
  Sentry.captureMessage(
    "coupon_events.redeemed_by is missing: redemptions are recorded without the processing admin. Apply db/apply/apply-redeem-audit.sql.",
    { level: "warning", tags: { area: "redeem" } }
  );
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 관리자 화면(/admin/redeem)용. 관리자는 모든 매장의 쿠폰을 처리할 수 있다.
export async function processRedeem(
  _prevState: RedeemState,
  formData: FormData
): Promise<RedeemState> {
  // 처리한 관리자의 ID — 사용 기록에 "누가 처리했는가"를 남기는 데 쓴다.
  const adminId = await requireAdminUser();
  return runRedeem({ userId: adminId, actor: { isAdmin: true, staffStoreIds: [] } }, formData);
}

// 매장 직원 화면(/staff/redeem)용. 요청한 사람이 누구인지는 폼 값이 아니라 서버가 검증한 세션에서만 정한다.
// 관리자도 아니고 직원 연결도 없으면 거절하고, 직원은 자기 매장의 쿠폰만 처리할 수 있다(runRedeem 안에서 확인).
export async function processStaffRedeem(
  _prevState: RedeemState,
  formData: FormData
): Promise<RedeemState> {
  const who = await getRedeemActor();
  if (!who) throw new Error("権限がありません。");
  return runRedeem(who, formData);
}

async function runRedeem(
  who: { userId: string; actor: RedeemActor },
  formData: FormData
): Promise<RedeemState> {
  const { userId: processedBy, actor } = who;

  if (formData.get("confirm") === "true") {
    // 확정 단계: 쿠폰을 다시 조회해 화면 표시용 정보와 할인율을 얻고, 금액을 검사한 뒤 사용 처리한다.
    // (QR을 찍으면 바로 확정하던 방식은, 매장 매출을 남기기 위해 "금액 입력 → 확정"으로 바뀌었다)
    const issueEventId = String(formData.get("issueEventId") ?? "");
    const found = await lookupRedeem(processedBy, actor, issueEventId);
    if (found.step !== "found") return found;
    const checked = computeRedemptionAmounts(formData.get("bill"), found.discountPercent);
    if (!checked.ok) return { ...found, amountError: checked.reason };
    const result = await confirmRedeem(processedBy, actor, issueEventId, checked.amounts);
    return { ...result, storeName: found.storeName, couponTitle: found.couponTitle, nickname: found.nickname, discountPercent: found.discountPercent };
  }

  return lookupRedeem(processedBy, actor, extractCouponCode(String(formData.get("code") ?? "")));
}

async function confirmRedeem(
  processedBy: string,
  actor: RedeemActor,
  issueEventId: string,
  amounts: RedemptionAmounts | null
): Promise<RedeemState> {
  // 화면에서 넘어온 hidden 값(couponId/userId/reissueKey)은 믿지 않고, 발급 이벤트 ID 하나만 받아서
  // 나머지는 DB에서 다시 읽는다 — 서로 다른 쿠폰/회원 값이 섞여 들어와도 엉뚱한 사용 처리가 되지 않게.
  if (!UUID_RE.test(issueEventId)) return { step: "invalid" };

  const { data: issueRow } = await supabaseAdmin
    .from("coupon_events")
    .select("id, coupon_id, user_id, reissue_key, coupons(store_id, valid_from, valid_to, is_active, stores(is_active))")
    .eq("id", issueEventId)
    .eq("event_type", "issue")
    .maybeSingle();
  if (!issueRow || !issueRow.user_id) return { step: "invalid" };

  // 직원은 자기 매장의 쿠폰만 — 다른 사용 처리 검사보다 먼저, 그리고 쿠폰 정보는 하나도 돌려주지 않고 거절한다.
  const confirmCoupon = issueRow.coupons as unknown as {
    store_id: string | null;
    valid_from: string | null;
    valid_to: string;
    is_active: boolean;
    stores: { is_active: boolean } | null;
  } | null;
  if (!canRedeemForStore(actor, confirmCoupon?.store_id)) return { step: "forbidden" };
  if (isOwnCoupon(actor, processedBy, issueRow.user_id)) return { step: "own" };

  const couponId = issueRow.coupon_id;
  const userId = issueRow.user_id;
  const reissueKey = issueRow.reissue_key || "0";

  // 재확인: 그 사이 다른 관리자가 먼저 처리했을 수도 있으니 마지막에 한 번 더 체크
  // (재사용 가능 쿠폰은 같은 period 안에서만 "이미 사용됨"으로 본다)
  const { data: existingUse } = await supabaseAdmin
    .from("coupon_events")
    .select("id")
    .eq("coupon_id", couponId)
    .eq("user_id", userId)
    .eq("event_type", "use")
    .eq("reissue_key", reissueKey)
    .maybeSingle();
  if (existingUse) return { step: "used" };

  // 재확인: 대기하는 사이 유효기간이 지났거나 일시중지됐을 수도 있으니 마지막에 한 번 더 체크
  const couponRow = confirmCoupon;
  if (couponRow && couponRow.valid_to < todayKST()) {
    return { step: "expired" };
  }
  // 화면에 「利用期間: 시작일〜종료일」로 안내하므로, 시작일 전에는 매장에서 사용 처리하지 않는다(한국 날짜 기준).
  if (couponRow && isBeforeStart(couponRow.valid_from, todayKST())) {
    return { step: "not_started", validFrom: couponRow.valid_from ?? undefined };
  }
  if (couponRow && (!couponRow.is_active || !couponRow.stores?.is_active)) {
    return { step: "unavailable" };
  }

  // 사용 기록은 (회원, 쿠폰, 사이클) 부분 유니크 인덱스가 최종 방어선이다. 동시에 두 번 처리되면
  // 한쪽 insert가 실패하는데, 그때는 포인트도 주지 않아야 한다(이전엔 insert 결과를 무시해서 포인트가 두 번 적립될 수 있었음).
  // redeemed_by(처리자, 20261028)·결제 금액(20261206) 컬럼이 아직 운영 DB에 없으면 그 값만 빼고 저장해서
  // 사용 처리 자체는 멈추지 않게 한다(insertUseEvent 안에서 "컬럼 없음" 오류일 때만 다시 시도).
  const { error: useError, droppedAmounts, droppedAudit } = await insertUseEvent(
    { coupon_id: couponId, user_id: userId, reissue_key: reissueKey },
    {
      redeemed_by: processedBy,
      ...(amounts ? { bill_amount: amounts.bill, discount_amount: amounts.discount, paid_amount: amounts.paid } : {}),
    }
  );
  if (droppedAudit) warnMissingAuditColumn();
  if (droppedAmounts) warnMissingAmountColumns();
  if (useError) {
    if (useError.code === "23505") return { step: "used" };
    Sentry.captureException(new Error(`redeem: use event insert failed (${useError.code})`));
    return { step: "invalid" };
  }

  // 쿠폰 사용 시 포인트 적립
  const { error: pointError } = await supabaseAdmin.from("point_events").insert({
    user_id: userId,
    points: POINTS_PER_USE,
    reason: "クーポン利用",
    coupon_id: couponId,
  });
  if (pointError) {
    // 사용 처리 자체는 이미 끝났으므로 실패로 돌려보내지 않고, 운영자가 알 수 있게 기록만 남긴다.
    Sentry.captureException(new Error(`redeem: point award failed (${pointError.code}) for issue ${issueEventId}`));
  }

  const pointsAwarded = pointError ? 0 : POINTS_PER_USE;
  return amounts
    ? { step: "done", pointsAwarded, billAmount: amounts.bill, discountAmount: amounts.discount, paidAmount: amounts.paid }
    : { step: "done", pointsAwarded };
}

async function lookupRedeem(processedBy: string, actor: RedeemActor, code: string): Promise<RedeemState> {
  if (!code) return { step: "input" };
  if (!UUID_RE.test(code)) return { step: "invalid" };

  // coupon_events 는 users 를 두 번 참조한다(user_id = 손님, redeemed_by = 처리한 사람). 여기서 users(...) 를
  // 끼워 읽으면 PostgREST 가 어느 쪽인지 몰라 조회 자체가 실패하고(PGRST201) 모든 코드가 「見つかりません」이 된다.
  // 그래서 닉네임은 아래에서 따로 읽는다(tests/pilot-1207.test.mjs 가 이 실수를 다시 막는다).
  const { data: issueRow, error: issueError } = await supabaseAdmin
    .from("coupon_events")
    .select("id, coupon_id, user_id, reissue_key, coupons(title, store_id, valid_from, valid_to, is_active, stores(name, is_active))")
    .eq("id", code)
    .eq("event_type", "issue")
    .maybeSingle();
  if (issueError) {
    // "코드 없음"과 구분할 수 있게 남긴다 — 조회 실패를 손님 코드 문제로 보이게 하지 않는다.
    Sentry.captureException(new Error(`redeem lookup failed (${issueError.code ?? "no-code"})`), { tags: { area: "redeem" } });
  }

  const issue = issueRow as unknown as IssueRow | null;
  if (!issue || !issue.user_id) return { step: "invalid" };

  // 직원은 자기 매장의 쿠폰만 조회할 수 있다. 다른 매장의 쿠폰이면 제목·회원·상태를 알려주지 않는다.
  if (!canRedeemForStore(actor, issue.coupons?.store_id)) return { step: "forbidden" };
  if (isOwnCoupon(actor, processedBy, issue.user_id)) return { step: "own" };

  if (issue.coupons && issue.coupons.valid_to < todayKST()) {
    return { step: "expired" };
  }
  if (issue.coupons && isBeforeStart(issue.coupons.valid_from, todayKST())) {
    return { step: "not_started", validFrom: issue.coupons.valid_from ?? undefined };
  }

  if (issue.coupons && (!issue.coupons.is_active || !issue.coupons.stores?.is_active)) {
    return { step: "unavailable" };
  }

  const { data: useRow } = await supabaseAdmin
    .from("coupon_events")
    .select("id")
    .eq("coupon_id", issue.coupon_id)
    .eq("user_id", issue.user_id)
    .eq("event_type", "use")
    .eq("reissue_key", issue.reissue_key)
    .maybeSingle();

  if (useRow) return { step: "used" };

  const [discountPercent, { data: buyer }] = await Promise.all([
    getCouponDiscountPercent(issue.coupon_id),
    supabaseAdmin.from("users").select("nickname").eq("id", issue.user_id).maybeSingle(),
  ]);

  return {
    step: "found",
    discountPercent,
    issueEventId: issue.id,
    couponId: issue.coupon_id,
    userId: issue.user_id,
    reissueKey: issue.reissue_key,
    storeName: issue.coupons?.stores?.name,
    couponTitle: issue.coupons?.title,
    nickname: (buyer as { nickname: string | null } | null)?.nickname ?? undefined,
  };
}
