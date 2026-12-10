"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdmin } from "@/lib/admin";
import { pretranslate } from "@/i18n/content";
import { isMissingColumnError } from "@/lib/audit";

// saved: 방금 등록한 쿠폰이 공개인지 비공개인지 (등록 화면에 안내를 띄우는 데 쓴다)
export type CouponFormState = { error?: string; saved?: "public" | "hidden" };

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

function parseCouponForm(formData: FormData): { value: CouponInput } | { error: string } {
  const storeId = String(formData.get("storeId") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const discountInfo = String(formData.get("discountInfo") ?? "").trim();
  const validFrom = String(formData.get("validFrom") ?? "");
  const validTo = String(formData.get("validTo") ?? "");
  const usageCondition = String(formData.get("usageCondition") ?? "").trim();

  if (!storeId) return { error: "店舗を選択してください。" };
  if (!title) return { error: "クーポン名を入力してください。" };
  if (title.length > 100) return { error: "クーポン名は100文字以内で入力してください。" };
  if (discountInfo.length > 100) return { error: "割引内容は100文字以内で入力してください。" };
  if (usageCondition.length > 300) return { error: "利用条件は300文字以内で入力してください。" };
  if (!isRealDate(validFrom) || !isRealDate(validTo)) {
    return { error: "利用期間を入力してください。" };
  }
  if (validFrom > validTo) {
    return { error: "利用開始日は終了日より前にしてください。" };
  }

  const regularPrice = parseOptionalInt(formData.get("regularPrice"), 0, MAX_PRICE_KRW);
  const discountedPrice = parseOptionalInt(formData.get("discountedPrice"), 0, MAX_PRICE_KRW);
  if (regularPrice === undefined || discountedPrice === undefined) {
    return { error: "価格は0以上の整数（ウォン）で入力してください。" };
  }
  if (regularPrice !== null && discountedPrice !== null && discountedPrice > regularPrice) {
    return { error: "クーポン価格は正規価格以下にしてください。" };
  }

  const quantityLimit = parseOptionalInt(formData.get("quantityLimit"), 1, MAX_QUANTITY);
  if (quantityLimit === undefined) {
    return { error: "数量は1以上の整数で入力してください。" };
  }

  const reusableAfterDays = parseOptionalInt(formData.get("reusableAfterDays"), 1, MAX_REUSABLE_DAYS);
  if (reusableAfterDays === undefined) {
    return { error: "再利用間隔は1〜365の整数（日）で入力してください。" };
  }

  const discountPercent = parseOptionalInt(formData.get("discountPercent"), 1, 100);
  if (discountPercent === undefined) {
    return { error: "割引率は1〜100の整数（%）で入力してください。" };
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
  "割引率を保存するには、先にデータベースの設定（db/apply/apply-sales-community.sql）が必要です。割引率を空欄にすれば今すぐ保存できます。";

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
  if ("error" in parsed) return { error: parsed.error };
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
    return { error: error === DISCOUNT_COLUMN_MISSING ? DISCOUNT_COLUMN_MISSING : "登録に失敗しました。" };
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
  if ("error" in parsed) return { error: parsed.error };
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
    return { error: error === DISCOUNT_COLUMN_MISSING ? DISCOUNT_COLUMN_MISSING : "更新に失敗しました。" };
  }

  pretranslate([v.title, v.discountInfo, v.usageCondition]);
  revalidatePath("/admin/coupons");
  revalidatePath("/coupons");
  redirect("/admin/coupons");
}

export async function deleteCoupon(couponId: string) {
  await requireAdmin();
  // 쿠폰을 지우면 DB가 연쇄로 모든 회원의 받은/사용 기록까지 지워 버린다(포인트 내역과의 연결도 끊김).
  // 이력이 있는 쿠폰은 삭제하지 않고 "掲載停止"로 바꿔서 기록을 지킨다.
  const { count, error } = await supabaseAdmin
    .from("coupon_events")
    .select("id", { count: "exact", head: true })
    .eq("coupon_id", couponId)
    .in("event_type", ["issue", "use"]);
  // 이력 확인에 실패했으면 "이력 없음"으로 보지 않는다 — 지우면 되돌릴 수 없으므로 비공개로만 바꾼다.
  if (error) Sentry.captureException(new Error(`coupon delete: history check failed (${error.code ?? "no-code"})`));
  if (error || count == null || count > 0) {
    await supabaseAdmin.from("coupons").update({ is_active: false }).eq("id", couponId);
  } else {
    await supabaseAdmin.from("coupons").delete().eq("id", couponId);
  }
  revalidatePath("/admin/coupons");
  revalidatePath("/coupons");
}
