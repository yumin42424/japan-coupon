"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { CATEGORIES, AREAS } from "@/lib/taxonomy";
import { requireAdmin } from "@/lib/admin";
import { listHref, safeReturnParams } from "../_lib/list";

const VALID_CATEGORIES = new Set<string>(CATEGORIES.map((c) => c.value));
const VALID_AREAS = new Set<string>(AREAS.map((a) => a.value));
const SLUG_RE = /^[a-z0-9-]+$/;

// field: 오류가 난 입력칸의 name, saved: 방금 만든 페이지의 주소(slug)
export type LandingPageFormState = { error?: string; field?: string; saved?: string };

// 삭제 뒤 돌아갈 목록의 조건으로 허용하는 주소 값
const LIST_KEYS = ["q", "category", "area", "sort", "page"] as const;

export async function createLandingPage(
  _prevState: LandingPageFormState,
  formData: FormData
): Promise<LandingPageFormState> {
  await requireAdmin();

  const slug = (formData.get("slug") as string)?.trim().toLowerCase();
  const utmSource = (formData.get("utmSource") as string)?.trim();
  const utmCampaign = (formData.get("utmCampaign") as string)?.trim();
  const targetCategory = formData.get("targetCategory") as string;
  const targetArea = formData.get("targetArea") as string;

  if (!slug || !SLUG_RE.test(slug)) {
    return {
      error: "주소 이름은 영문 소문자, 숫자, 하이픈(-)만 쓸 수 있습니다.",
      field: "slug",
    };
  }
  if (targetCategory && !VALID_CATEGORIES.has(targetCategory)) {
    return { error: "업종 값이 올바르지 않습니다.", field: "targetCategory" };
  }
  if (targetArea && !VALID_AREAS.has(targetArea)) {
    return { error: "지역 값이 올바르지 않습니다.", field: "targetArea" };
  }

  const { data: existing } = await supabaseAdmin
    .from("landing_pages")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();
  if (existing) {
    return { error: "이미 사용 중인 주소 이름입니다.", field: "slug" };
  }

  const { error } = await supabaseAdmin.from("landing_pages").insert({
    slug,
    utm_source: utmSource || null,
    utm_campaign: utmCampaign || null,
    target_category: targetCategory || null,
    target_area: targetArea || null,
  });

  if (error) {
    return { error: "등록하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }

  revalidatePath("/admin/landing-pages");
  return { saved: slug };
}

// returnTo: 삭제를 누른 목록의 조건(검색어·필터·페이지). 처리 뒤 같은 목록으로 돌아가 결과를 알려 준다.
export async function deleteLandingPage(id: string, returnTo: string) {
  await requireAdmin();
  const { error } = await supabaseAdmin.from("landing_pages").delete().eq("id", id);
  if (error) Sentry.captureException(new Error(`landing page delete failed (${error.code ?? "no-code"})`));
  revalidatePath("/admin/landing-pages");
  redirect(
    listHref("/admin/landing-pages", { ...safeReturnParams(returnTo, LIST_KEYS), notice: error ? "delete_failed" : "deleted" })
  );
}
