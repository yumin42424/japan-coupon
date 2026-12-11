"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { shouldAnnounceStore } from "@/lib/store-publish";
import { CATEGORIES, AREAS } from "@/lib/taxonomy";
import { requireAdmin } from "@/lib/admin";
import { sendLinePush, textMessage } from "@/lib/line-push";
import { pretranslate } from "@/i18n/content";
import { listHref, safeReturnParams } from "../_lib/list";

const VALID_CATEGORIES = new Set<string>(CATEGORIES.map((c) => c.value));
const VALID_AREAS = new Set<string>(AREAS.map((a) => a.value));
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://japan-coupon-five.vercel.app";

// 관심지역으로 그 エリア를 등록해둔 회원 중 LINE 연동 + 마케팅 수신에 동의한 사람에게만 신규 매장 소식을 보낸다
// (신규 매장 안내는 판촉 성격의 메시지라 동의 없이 보내면 안 된다).
async function notifyInterestedUsersOfNewStore(area: string, storeName: string) {
  const areaInfo = AREAS.find((a) => a.value === area);
  const { data: interested } = await supabaseAdmin
    .from("user_interest_areas")
    .select("users!inner(line_user_id, marketing_agreed_at)")
    .eq("area", area)
    .not("users.line_user_id", "is", null)
    .not("users.marketing_agreed_at", "is", null);

  const message = textMessage(
    `🆕${areaInfo?.ja ?? area}に新しいお店が登録されました！\n\n${storeName}\n\n${SITE_URL}/areas/${area}`
  );

  for (const row of (interested ?? []) as unknown as { users: { line_user_id: string | null } | null }[]) {
    const lineUserId = row.users?.line_user_id;
    if (lineUserId) await sendLinePush(lineUserId, [message]);
  }
}

// 손님이 이 매장 쿠폰을 보거나 받은 기록, 또는 후기가 있는지. 잠시 내렸다가 다시 공개할 때
// "새 매장" 알림을 또 보내지 않기 위해 쓴다. 확인에 실패하면 알림을 보내지 않는 쪽(true)으로 둔다.
async function storeHasCustomerActivity(storeId: string): Promise<boolean> {
  const { data: coupons, error: couponError } = await supabaseAdmin.from("coupons").select("id").eq("store_id", storeId);
  if (couponError) {
    Sentry.captureException(new Error(`store activity check failed (${couponError.code ?? "no-code"})`));
    return true;
  }
  const couponIds = (coupons ?? []).map((c) => c.id);
  if (couponIds.length > 0) {
    const { count, error } = await supabaseAdmin
      .from("coupon_events")
      .select("id", { count: "exact", head: true })
      .in("coupon_id", couponIds);
    if (error) {
      Sentry.captureException(new Error(`store activity check failed (${error.code ?? "no-code"})`));
      return true;
    }
    if ((count ?? 0) > 0) return true;
  }
  const { count, error } = await supabaseAdmin
    .from("reviews")
    .select("id", { count: "exact", head: true })
    .eq("store_id", storeId);
  if (error) {
    Sentry.captureException(new Error(`store activity check failed (${error.code ?? "no-code"})`));
    return true;
  }
  return (count ?? 0) > 0;
}

// saved: 방금 등록한 매장이 공개인지 비공개인지 (등록 화면에 안내를 띄우는 데 쓴다)
// field: 오류가 난 입력칸의 name (그 칸 아래에 오류 문구를 보여 주는 데 쓴다)
export type StoreFormState = { error?: string; field?: string; saved?: "public" | "hidden" };

// 삭제 뒤 돌아갈 매장 목록의 조건으로 허용하는 주소 값
const LIST_KEYS = ["q", "status", "category", "area", "sort", "page"] as const;

// 한국 안에 있는 매장만 등록하므로 좌표도 한국 범위로 검증한다 (위도/경도를 뒤바꿔 넣는 실수 방지).
const KOREA_LAT = { min: 33, max: 39 };
const KOREA_LNG = { min: 124, max: 132 };

function parseStoreCoordinates(
  latitudeRaw: string,
  longitudeRaw: string
): { latitude: number | null; longitude: number | null; error?: string } {
  const hasLat = !!latitudeRaw?.trim();
  const hasLng = !!longitudeRaw?.trim();
  if (!hasLat && !hasLng) return { latitude: null, longitude: null };
  if (hasLat !== hasLng) {
    return { latitude: null, longitude: null, error: "위도와 경도는 둘 다 입력해 주세요." };
  }
  const latitude = Number(latitudeRaw);
  const longitude = Number(longitudeRaw);
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < KOREA_LAT.min ||
    latitude > KOREA_LAT.max ||
    longitude < KOREA_LNG.min ||
    longitude > KOREA_LNG.max
  ) {
    return {
      latitude: null,
      longitude: null,
      error: "위도·경도는 한국 안의 값으로 입력해 주세요(위도 33~39, 경도 124~132).",
    };
  }
  return { latitude, longitude };
}

const MAX_TEXT = { name: 100, address: 200, businessHours: 200, reservationInfo: 300 };
function checkStoreTextLengths(v: {
  name: string;
  address?: string;
  businessHours?: string;
  reservationInfo?: string;
}): { error: string; field: string } | null {
  if (v.name.length > MAX_TEXT.name) return { error: "매장명은 100자 이내로 입력해 주세요.", field: "name" };
  if ((v.address?.length ?? 0) > MAX_TEXT.address) return { error: "주소는 200자 이내로 입력해 주세요.", field: "address" };
  if ((v.businessHours?.length ?? 0) > MAX_TEXT.businessHours) {
    return { error: "영업시간은 200자 이내로 입력해 주세요.", field: "businessHours" };
  }
  if ((v.reservationInfo?.length ?? 0) > MAX_TEXT.reservationInfo) {
    return { error: "예약 방법은 300자 이내로 입력해 주세요.", field: "reservationInfo" };
  }
  return null;
}

export async function createStore(
  _prevState: StoreFormState,
  formData: FormData
): Promise<StoreFormState> {
  await requireAdmin();

  const name = (formData.get("name") as string)?.trim();
  const category = formData.get("category") as string;
  const area = formData.get("area") as string;
  const lineAvailable = formData.get("lineAvailable") === "on";
  const popularWithJapanese = formData.get("popularWithJapanese") === "on";
  // 체크하지 않으면 비공개로 등록한다(DB 기본값은 공개라서 항상 값을 직접 넣는다).
  const isActive = formData.get("isActive") === "on";
  // "공개할 때 LINE 알림을 보내지 않음": 시범 매장·재공개 등 알림을 보내고 싶지 않을 때
  const skipNotice = formData.get("skipNotice") === "on";
  const address = (formData.get("address") as string)?.trim();
  const businessHours = (formData.get("businessHours") as string)?.trim();
  const reservationInfo = (formData.get("reservationInfo") as string)?.trim();
  const { latitude, longitude, error: coordError } = parseStoreCoordinates(
    formData.get("latitude") as string,
    formData.get("longitude") as string
  );

  if (!name) return { error: "매장명을 입력해 주세요.", field: "name" };
  const lengthError = checkStoreTextLengths({ name, address, businessHours, reservationInfo });
  if (lengthError) return lengthError;
  if (coordError) return { error: coordError, field: "latitude" };
  if (!VALID_CATEGORIES.has(category)) {
    return { error: "업종을 선택해 주세요.", field: "category" };
  }
  if (!VALID_AREAS.has(area)) {
    return { error: "지역을 선택해 주세요.", field: "area" };
  }

  const { error } = await supabaseAdmin.from("stores").insert({
    name,
    category,
    area,
    line_available: lineAvailable,
    popular_with_japanese: popularWithJapanese,
    is_active: isActive,
    address: address || null,
    business_hours: businessHours || null,
    reservation_info: reservationInfo || null,
    latitude,
    longitude,
  });

  if (error) {
    return { error: "등록하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }

  if (shouldAnnounceStore({ wasPublic: false, isPublic: isActive, isDemo: false, hasCustomerActivity: false, skipNotice })) {
    await notifyInterestedUsersOfNewStore(area, name);
  }

  pretranslate([name, address, businessHours, reservationInfo]);
  revalidatePath("/admin/stores");
  revalidatePath("/admin/coupons");
  return { saved: isActive ? "public" : "hidden" };
}

export async function updateStore(
  storeId: string,
  _prevState: StoreFormState,
  formData: FormData
): Promise<StoreFormState> {
  await requireAdmin();

  const name = (formData.get("name") as string)?.trim();
  const category = formData.get("category") as string;
  const area = formData.get("area") as string;
  const lineAvailable = formData.get("lineAvailable") === "on";
  const popularWithJapanese = formData.get("popularWithJapanese") === "on";
  const isActive = formData.get("isActive") === "on";
  // "공개할 때 LINE 알림을 보내지 않음": 시범 매장·재공개 등 알림을 보내고 싶지 않을 때
  const skipNotice = formData.get("skipNotice") === "on";
  const address = (formData.get("address") as string)?.trim();
  const businessHours = (formData.get("businessHours") as string)?.trim();
  const reservationInfo = (formData.get("reservationInfo") as string)?.trim();
  const { latitude, longitude, error: coordError } = parseStoreCoordinates(
    formData.get("latitude") as string,
    formData.get("longitude") as string
  );

  if (!name) return { error: "매장명을 입력해 주세요.", field: "name" };
  const lengthError = checkStoreTextLengths({ name, address, businessHours, reservationInfo });
  if (lengthError) return lengthError;
  if (coordError) return { error: coordError, field: "latitude" };
  if (!VALID_CATEGORIES.has(category)) {
    return { error: "업종을 선택해 주세요.", field: "category" };
  }
  if (!VALID_AREAS.has(area)) {
    return { error: "지역을 선택해 주세요.", field: "area" };
  }

  // 공개 여부가 바뀌는지 보려고 저장 전 상태를 읽는다 (비공개 → 공개가 되는 순간에 "새 매장" 알림)
  const { data: before } = await supabaseAdmin
    .from("stores")
    .select("is_active, is_demo")
    .eq("id", storeId)
    .maybeSingle();

  const { error } = await supabaseAdmin
    .from("stores")
    .update({
      name,
      category,
      area,
      line_available: lineAvailable,
      popular_with_japanese: popularWithJapanese,
      is_active: isActive,
      address: address || null,
      business_hours: businessHours || null,
      reservation_info: reservationInfo || null,
      latitude,
      longitude,
    })
    .eq("id", storeId);

  if (error) {
    return { error: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }

  // 저장 전 상태를 못 읽었으면(before 없음) 이미 공개였던 것으로 보고 알리지 않는다.
  const wasPublic = before ? before.is_active : true;
  const isDemo = before?.is_demo ?? false;
  if (!wasPublic && isActive && !isDemo && !skipNotice) {
    const hasCustomerActivity = await storeHasCustomerActivity(storeId);
    if (shouldAnnounceStore({ wasPublic, isPublic: isActive, isDemo, hasCustomerActivity, skipNotice })) {
      await notifyInterestedUsersOfNewStore(area, name);
    }
  }

  pretranslate([name, address, businessHours, reservationInfo]);
  revalidatePath("/admin/stores");
  revalidatePath("/admin/coupons");
  redirect("/admin/stores?notice=updated");
}

// returnTo: 삭제를 누른 목록의 조건(검색어·필터·페이지). 처리 뒤 같은 목록으로 돌아가 결과를 알려 준다.
export async function deleteStore(storeId: string, returnTo: string) {
  await requireAdmin();
  // 매장을 지우면 소속 쿠폰·리뷰·회원의 이용 기록이 연쇄로 함께 지워진다 — 이력이 있으면 삭제 대신 비공개로 바꾼다.
  // 확인 중 하나라도 실패하면 "이력 없음"으로 보지 않는다 — 지우면 되돌릴 수 없으므로 비공개로만 바꾼다.
  const { data: coupons, error: couponError } = await supabaseAdmin.from("coupons").select("id").eq("store_id", storeId);
  const couponIds = (coupons ?? []).map((c) => c.id);
  let checkFailed = !!couponError;
  let hasHistory = false;
  if (!checkFailed && couponIds.length > 0) {
    const { count, error } = await supabaseAdmin
      .from("coupon_events")
      .select("id", { count: "exact", head: true })
      .in("coupon_id", couponIds)
      .in("event_type", ["issue", "use"]);
    if (error || count == null) checkFailed = true;
    else hasHistory = count > 0;
  }
  if (!checkFailed && !hasHistory) {
    const { count, error } = await supabaseAdmin.from("reviews").select("id", { count: "exact", head: true }).eq("store_id", storeId);
    if (error || count == null) checkFailed = true;
    else hasHistory = count > 0;
  }
  if (checkFailed) Sentry.captureException(new Error("store delete: history check failed"));
  // 아래 notice 는 화면에 결과를 알려 주기 위한 값일 뿐이고, 무엇을 지우고 무엇을 비공개로 돌릴지는 위 판단 그대로다.
  let notice: string;
  if (checkFailed || hasHistory) {
    const { error: hideError } = await supabaseAdmin.from("stores").update({ is_active: false }).eq("id", storeId);
    notice = hideError ? "delete_failed" : checkFailed ? "deactivated_unchecked" : "deactivated";
  } else {
    const { error: deleteError } = await supabaseAdmin.from("stores").delete().eq("id", storeId);
    notice = deleteError ? "delete_failed" : "deleted";
  }
  revalidatePath("/admin/stores");
  revalidatePath("/admin/coupons");
  redirect(listHref("/admin/stores", { ...safeReturnParams(returnTo, LIST_KEYS), notice }));
}
