"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdmin } from "@/lib/admin";
import { pretranslate } from "@/i18n/content";
import { isMissingColumnError } from "@/lib/audit";
import { listHref, safeReturnParams } from "../_lib/list";

// saved: 방금 등록한 쿠폰이 공개인지 비공개인지 (등록 화면에 안내를 띄우는 데 쓴다)
// field: 오류가 난 입력칸의 name (그 칸 아래에 오류 문구를 보여 주는 데 쓴다)
export type CouponFormState = { error?: string; field?: string; saved?: "public" | "hidden" };

// 삭제 뒤 돌아갈 쿠폰 목록의 조건으로 허용하는 주소 값
const LIST_KEYS = ["q", "status", "category", "area", "sort", "page"] as const;

// 가격은 전부 한국 원화(KRW) 정수로 저장·표시한다 (공개 화면은 ₩ 표기 + 실시간 환율 기반 엔화 환산).
const MAX_PRICE_KRW = 100_000_000;
const MAX_QUANTITY = 1_000_000;
const MAX_REUSABLE_DAYS = 365;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

type CouponInput = {
  storeId: string;
  title: string;
  discountInfo: string | null;
  validFrom: string;
  validTo: string;
  memberOnly: boolean;
  usageCondition: string | null;
  regularPrice: number | null;
  discountedPrice: number | null;
  quantityLimit: number | null;
  reusableAfterDays: number | null;
  discountPercent: number | null;
};

function isRealDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

// 빈 값이면 null, 정수가 아니거나 범위를 벗어나면 undefined(=오류).
function parseOptionalInt(raw: FormDataEntryValue | null, min: number, max: number): number | null | undefined {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (!text) return null;
  if (!/^\d+$/.test(text)) return undefined;
  const n = Number(text);
  return n >= min && n <= max ? n : undefined;
}

function parseCouponForm(formData: FormData): { value: CouponInput } | { error: string; field: string } {
  const storeId = String(formData.get("storeId") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const discountInfo = String(formData.get("discountInfo") ?? "").trim();
  const validFrom = String(formData.get("validFrom") ?? "");
  const validTo = String(formData.get("validTo") ?? "");
  const usageCondition = String(formData.get("usageCondition") ?? "").trim();

  if (!storeId) return { error: "매장을 선택해 주세요.", field: "storeId" };
  if (!title) return { error: "쿠폰명을 입력해 주세요.", field: "title" };
  if (title.length > 100) return { error: "쿠폰명은 100자 이내로 입력해 주세요.", field: "title" };
  if (discountInfo.length > 100) return { error: "할인 내용은 100자 이내로 입력해 주세요.", field: "discountInfo" };
  if (usageCondition.length > 300) return { error: "이용 조건은 300자 이내로 입력해 주세요.", field: "usageCondition" };
  if (!isRealDate(validFrom) || !isRealDate(validTo)) {
    return { error: "이용 기간(시작일·종료일)을 입력해 주세요.", field: isRealDate(validFrom) ? "validTo" : "validFrom" };
  }
  if (validFrom > validTo) {
    return { error: "시작일은 종료일보다 늦을 수 없습니다.", field: "validTo" };
  }

  const regularPrice = parseOptionalInt(formData.get("regularPrice"), 0, MAX_PRICE_KRW);
  const discountedPrice = parseOptionalInt(formData.get("discountedPrice"), 0, MAX_PRICE_KRW);
  if (regularPrice === undefined || discountedPrice === undefined) {
    return { error: "가격은 0 이상의 정수(원)로 입력해 주세요.", field: regularPrice === undefined ? "regularPrice" : "discountedPrice" };
  }
  if (regularPrice !== null && discountedPrice !== null && discountedPrice > regularPrice) {
    return { error: "쿠폰 가격은 정가보다 클 수 없습니다.", field: "discountedPrice" };
  }

  const quantityLimit = parseOptionalInt(formData.get("quantityLimit"), 1, MAX_QUANTITY);
  if (quantityLimit === undefined) {
    return { error: "수량은 1 이상의 정수로 입력해 주세요.", field: "quantityLimit" };
  }

  const reusableAfterDays = parseOptionalInt(formData.get("reusableAfterDays"), 1, MAX_REUSABLE_DAYS);
  if (reusableAfterDays === undefined) {
    return { error: "재사용 간격은 1~365 사이의 정수(일)로 입력해 주세요.", field: "reusableAfterDays" };
  }

  const discountPercent = parseOptionalInt(formData.get("discountPercent"), 1, 100);
  if (discountPercent === undefined) {
    return { error: "할인율은 1~100 사이의 정수(%)로 입력해 주세요.", field: "discountPercent" };
  }

  return {
    value: {
      storeId,
      title,
      discountInfo: discountInfo || null,
      validFrom,
      validTo,
      memberOnly: formData.get("memberOnly") === "on",
      usageCondition: usageCondition || null,
      regularPrice,
      discountedPrice,
      quantityLimit,
      reusableAfterDays,
      discountPercent,
    },
  };
}

const DISCOUNT_COLUMN_MISSING =
  "할인율을 저장하려면 먼저 데이터베이스 설정(db/apply/apply-sales-community.sql)을 적용해야 합니다. 할인율을 비워 두면 지금 바로 저장할 수 있습니다.";

// discount_percent 는 20261206 마이그레이션으로 추가되는 컬럼이다. 아직 없으면:
//   · 할인율을 비워 두었으면 그 컬럼 없이 저장(지금처럼 동작)
//   · 할인율을 입력했으면 저장하지 않고 이유를 알려 준다(입력값을 조용히 버리지 않는다)
async function writeWithDiscountPercent(
  discountPercent: number | null,
  write: (extra: { discount_percent?: number | null }) => PromiseLike<{ error: { code?: string; message: string } | null }>
): Promise<{ error: string | null }> {
  const first = await write({ discount_percent: discountPercent });
  if (!first.error) return { error: null };
  if (!isMissingColumnError(first.error, "discount_percent")) return { error: first.error.message };
  if (discountPercent !== null) return { error: DISCOUNT_COLUMN_MISSING };
  const retry = await write({});
  return { error: retry.error ? retry.error.message : null };
}

export async function createCoupon(
  _prevState: CouponFormState,
  formData: FormData
): Promise<CouponFormState> {
  await requireAdmin();

  const parsed = parseCouponForm(formData);
  if ("error" in parsed) return { error: parsed.error, field: parsed.field };
  const v = parsed.value;
  // 체크하지 않으면 비공개로 등록한다(DB 기본값은 공개라서 항상 값을 직접 넣는다).
  const isActive = formData.get("isActive") === "on";

  const row = {
    store_id: v.storeId,
    title: v.title,
    discount_info: v.discountInfo,
    valid_from: v.validFrom,
    valid_to: v.validTo,
    member_only: v.memberOnly,
    usage_condition: v.usageCondition,
    regular_price: v.regularPrice,
    discounted_price: v.discountedPrice,
    quantity_limit: v.quantityLimit,
    reusable_after_days: v.reusableAfterDays,
    is_active: isActive,
  };
  const { error } = await writeWithDiscountPercent(v.discountPercent, (extra) => supabaseAdmin.from("coupons").insert({ ...row, ...extra }));

  if (error) {
    return error === DISCOUNT_COLUMN_MISSING
      ? { error: DISCOUNT_COLUMN_MISSING, field: "discountPercent" }
      : { error: "등록하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }

  pretranslate([v.title, v.discountInfo, v.usageCondition]);
  revalidatePath("/admin/coupons");
  revalidatePath("/coupons");
  return { saved: isActive ? "public" : "hidden" };
}

export async function updateCoupon(
  couponId: string,
  _prevState: CouponFormState,
  formData: FormData
): Promise<CouponFormState> {
  await requireAdmin();

  const parsed = parseCouponForm(formData);
  if ("error" in parsed) return { error: parsed.error, field: parsed.field };
  const v = parsed.value;

  const { error } = await writeWithDiscountPercent(v.discountPercent, (extra) => supabaseAdmin
    .from("coupons")
    .update({
      ...extra,
      store_id: v.storeId,
      title: v.title,
      discount_info: v.discountInfo,
      valid_from: v.validFrom,
      valid_to: v.validTo,
      member_only: v.memberOnly,
      is_active: formData.get("isActive") === "on",
      usage_condition: v.usageCondition,
      regular_price: v.regularPrice,
      discounted_price: v.discountedPrice,
      quantity_limit: v.quantityLimit,
      reusable_after_days: v.reusableAfterDays,
    })
    .eq("id", couponId));

  if (error) {
    return error === DISCOUNT_COLUMN_MISSING
      ? { error: DISCOUNT_COLUMN_MISSING, field: "discountPercent" }
      : { error: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }

  pretranslate([v.title, v.discountInfo, v.usageCondition]);
  revalidatePath("/admin/coupons");
  revalidatePath("/coupons");
  redirect("/admin/coupons?notice=updated");
}

// returnTo: 삭제를 누른 목록의 조건(검색어·필터·페이지). 처리 뒤 같은 목록으로 돌아가 결과를 알려 준다.
export async function deleteCoupon(couponId: string, returnTo: string) {
  await requireAdmin();
  // 쿠폰을 지우면 DB가 연쇄로 모든 회원의 받은/사용 기록까지 지워 버린다(포인트 내역과의 연결도 끊김).
  // 이력이 있는 쿠폰은 삭제하지 않고 비공개로 바꿔서 기록을 지킨다.
  const { count, error } = await supabaseAdmin
    .from("coupon_events")
    .select("id", { count: "exact", head: true })
    .eq("coupon_id", couponId)
    .in("event_type", ["issue", "use"]);
  // 이력 확인에 실패했으면 "이력 없음"으로 보지 않는다 — 지우면 되돌릴 수 없으므로 비공개로만 바꾼다.
  if (error) Sentry.captureException(new Error(`coupon delete: history check failed (${error.code ?? "no-code"})`));
  // 아래 notice 는 화면에 결과를 알려 주기 위한 값일 뿐이고, 무엇을 지우고 무엇을 비공개로 돌릴지는 위 판단 그대로다.
  let notice: string;
  if (error || count == null || count > 0) {
    const { error: hideError } = await supabaseAdmin.from("coupons").update({ is_active: false }).eq("id", couponId);
    notice = hideError ? "delete_failed" : error || count == null ? "deactivated_unchecked" : "deactivated";
  } else {
    const { error: deleteError } = await supabaseAdmin.from("coupons").delete().eq("id", couponId);
    notice = deleteError ? "delete_failed" : "deleted";
  }
  revalidatePath("/admin/coupons");
  revalidatePath("/coupons");
  redirect(listHref("/admin/coupons", { ...safeReturnParams(returnTo, LIST_KEYS), notice }));
}
