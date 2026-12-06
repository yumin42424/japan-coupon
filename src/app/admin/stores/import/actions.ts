"use server";

import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdmin } from "@/lib/admin";
import { isMissingColumnError } from "@/lib/audit";
import { todayKST } from "@/lib/date";
import { pretranslate } from "@/i18n/content";
import { couponTextFor, parseStoreImport, type StoreDraft } from "@/lib/store-import";
import { inviteUrlFor, resolveMapCoords } from "@/lib/store-import-server";

export type ImportState = {
  error?: string;
  drafts?: StoreDraft[];
  created?: { storeId: string; name: string; inviteUrl: string; inviteExpiresAt: string }[];
  failed?: { name: string; reason: string }[];
};

// 붙여 넣은 글을 읽어 초안을 만든다. 좌표가 없고 구글 지도 짧은 링크만 있으면 서버가 링크를 따라가 좌표를 찾는다.
async function buildDrafts(text: string): Promise<{ drafts: StoreDraft[]; error?: string }> {
  const parsed = parseStoreImport(text, todayKST());
  if (parsed.error) return parsed;
  await Promise.all(
    parsed.drafts.map(async (d) => {
      if (d.latitude !== null || !d.mapUrl) return;
      const c = await resolveMapCoords(d.mapUrl);
      if (c) {
        d.latitude = c.lat;
        d.longitude = c.lng;
      } else {
        d.warnings.push("구글지도 링크에서 좌표를 찾지 못했습니다(좌표 없이 등록, 편집 화면에서 입력 가능)");
      }
    })
  );
  for (const d of parsed.drafts) {
    if (d.latitude === null && !d.mapUrl) d.warnings.push("좌표가 없어 '내 위치에서 찾기'에는 나오지 않습니다");
  }
  return parsed;
}

export async function runImport(_prev: ImportState, formData: FormData): Promise<ImportState> {
  await requireAdmin();
  const text = String(formData.get("text") ?? "");
  const intent = formData.get("intent");
  const { drafts, error } = await buildDrafts(text);
  if (error) return { error };

  if (intent !== "commit") return { drafts };

  // 등록: 화면에 보였던 초안을 믿지 않고 서버에서 다시 읽은 결과로만 만든다. 문제가 있는 매장은 건너뛴다.
  const created: NonNullable<ImportState["created"]> = [];
  const failed: NonNullable<ImportState["failed"]> = [];
  const today = todayKST();
  for (const d of drafts) {
    if (d.problems.length > 0 || !d.category || !d.area || !d.discountPercent) {
      failed.push({ name: d.name || "(이름 없음)", reason: d.problems.join(" / ") || "필수 항목 누락" });
      continue;
    }
    const { data: store, error: storeError } = await supabaseAdmin
      .from("stores")
      .insert({
        name: d.name,
        category: d.category,
        area: d.area,
        line_available: d.lineAvailable,
        popular_with_japanese: false,
        // 일괄 등록은 항상 비공개로 만든다. 관리자가 내용을 확인한 뒤 편집 화면에서 공개한다.
        is_active: false,
        address: d.address,
        business_hours: d.businessHours,
        reservation_info: d.reservationInfo,
        latitude: d.latitude,
        longitude: d.longitude,
      })
      .select("id")
      .single();
    if (storeError || !store) {
      failed.push({ name: d.name, reason: "매장 저장 실패" });
      Sentry.captureException(new Error(`store import: store insert failed (${storeError?.code ?? "no-code"})`));
      continue;
    }

    const text = couponTextFor(d.discountPercent);
    const coupon = {
      store_id: store.id,
      title: text.title,
      discount_info: text.discountInfo,
      valid_from: today,
      valid_to: d.validTo,
      member_only: false,
      usage_condition: d.usageCondition,
      regular_price: null,
      discounted_price: null,
      quantity_limit: d.quantityLimit,
      reusable_after_days: null,
      is_active: false,
    };
    let { error: couponError } = await supabaseAdmin.from("coupons").insert({ ...coupon, discount_percent: d.discountPercent });
    if (isMissingColumnError(couponError, "discount_percent")) {
      ({ error: couponError } = await supabaseAdmin.from("coupons").insert(coupon));
    }
    if (couponError) {
      failed.push({ name: d.name, reason: "매장은 만들었지만 쿠폰 저장 실패(쿠폰 관리에서 직접 등록)" });
      Sentry.captureException(new Error(`store import: coupon insert failed (${couponError.code ?? "no-code"})`));
    }

    pretranslate([d.name, d.address, d.businessHours, d.reservationInfo, text.title, text.discountInfo, d.usageCondition]);
    const invite = inviteUrlFor(store.id);
    created.push({ storeId: store.id, name: d.name, inviteUrl: invite.url, inviteExpiresAt: invite.expiresAt });
  }

  revalidatePath("/admin/stores");
  revalidatePath("/admin/coupons");
  return { drafts, created, failed };
}
