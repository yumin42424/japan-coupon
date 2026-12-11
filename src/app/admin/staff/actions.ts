"use server";

import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdmin, requireAdminUser } from "@/lib/admin";
import { inviteUrlFor } from "@/lib/store-import-server";
import { listHref, safeReturnParams } from "../_lib/list";

// field: 오류가 난 입력칸의 name
export type StaffFormState = { error?: string; field?: string; ok?: string };

// 연결 해제 뒤 돌아갈 직원 목록의 조건으로 허용하는 주소 값
const LIST_KEYS = ["q", "store", "sort", "page"] as const;

// 초대 링크로 들어올 때(staff/join/actions.ts)와 같은 상한. 관리자가 직접 추가할 때도 지킨다.
const MAX_STAFF_PER_STORE = 10;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MISSING_TABLE_MESSAGE =
  "직원 기능의 DB 설정이 아직 적용되지 않았습니다. db/apply/apply-store-staff.sql 을 실행해 주세요.";

function isMissingTable(code: string | undefined) {
  return code === "PGRST205" || code === "42P01";
}

// 회원을 매장 직원으로 연결한다. 이메일(@ 포함) 또는 닉네임 정확히 일치로 회원을 찾는다.
export async function addStaff(_prevState: StaffFormState, formData: FormData): Promise<StaffFormState> {
  const adminId = await requireAdminUser();

  const who = String(formData.get("who") ?? "").trim();
  const storeId = String(formData.get("storeId") ?? "");
  if (!who) return { error: "회원의 이메일 주소 또는 닉네임을 입력해 주세요.", field: "who" };
  if (who.length > 100) return { error: "입력한 내용이 너무 깁니다.", field: "who" };
  if (!UUID_RE.test(storeId)) return { error: "매장을 선택해 주세요.", field: "storeId" };

  const { data: store } = await supabaseAdmin.from("stores").select("id, name").eq("id", storeId).maybeSingle();
  if (!store) return { error: "매장을 찾을 수 없습니다.", field: "storeId" };

  let userId: string | null = null;
  let nickname = "";
  if (who.includes("@")) {
    const { data } = await supabaseAdmin
      .from("users")
      .select("id, nickname")
      .eq("email", who.toLowerCase())
      .maybeSingle();
    if (data) ({ id: userId, nickname } = data);
  } else {
    const { data } = await supabaseAdmin.from("users").select("id, nickname").eq("nickname", who).limit(2);
    if ((data?.length ?? 0) > 1) {
      return { error: "같은 닉네임의 회원이 여러 명입니다. 이메일 주소로 지정해 주세요.", field: "who" };
    }
    if (data?.[0]) ({ id: userId, nickname } = data[0]);
  }
  if (!userId) return { error: "해당하는 회원이 없습니다. 먼저 회원 가입을 하도록 안내해 주세요.", field: "who" };

  // 이미 이 매장 직원인 사람은 아래 insert가 "이미 등록됨"으로 알려 주므로, 새로 늘어나는 경우에만 상한을 본다.
  const { data: current, error: countError } = await supabaseAdmin
    .from("store_staff")
    .select("user_id")
    .eq("store_id", store.id);
  if (countError && isMissingTable(countError.code)) return { error: MISSING_TABLE_MESSAGE };
  const alreadyStaff = (current ?? []).some((row) => row.user_id === userId);
  if (!countError && !alreadyStaff && (current ?? []).length >= MAX_STAFF_PER_STORE) {
    return { error: `이 매장의 직원은 이미 ${MAX_STAFF_PER_STORE}명입니다. 먼저 기존 직원의 연결을 해제한 뒤 추가해 주세요.`, field: "storeId" };
  }

  const { error } = await supabaseAdmin
    .from("store_staff")
    .insert({ user_id: userId, store_id: store.id, created_by: adminId });
  if (error) {
    if (error.code === "23505") return { error: "이 회원은 이미 이 매장의 직원으로 등록되어 있습니다.", field: "who" };
    if (isMissingTable(error.code)) return { error: MISSING_TABLE_MESSAGE };
    Sentry.captureException(new Error(`staff add failed (${error.code ?? "no-code"})`));
    return { error: "등록하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }

  revalidatePath("/admin/staff");
  return { ok: `${nickname} 님을 「${store.name}」 직원으로 등록했습니다.` };
}

// returnTo: 해제를 누른 목록의 조건(검색어·필터·페이지). 처리 뒤 같은 목록으로 돌아가 결과를 알려 준다.
export async function removeStaff(userId: string, storeId: string, returnTo: string) {
  await requireAdmin();
  if (!UUID_RE.test(userId) || !UUID_RE.test(storeId)) return;
  const { error } = await supabaseAdmin.from("store_staff").delete().eq("user_id", userId).eq("store_id", storeId);
  if (error && !isMissingTable(error.code)) {
    Sentry.captureException(new Error(`staff remove failed (${error.code ?? "no-code"})`));
  }
  revalidatePath("/admin/staff");
  redirect(listHref("/admin/staff", { ...safeReturnParams(returnTo, LIST_KEYS), notice: error ? "remove_failed" : "removed" }));
}

export type InviteState = { error?: string; url?: string; expiresAt?: string; storeName?: string };

// 매장 직원 초대 링크(48시간). 매장 담당자가 이 링크로 가입·로그인하면 그 매장 직원으로 연결된다(/staff/join).
export async function createInviteLink(_prev: InviteState, formData: FormData): Promise<InviteState> {
  await requireAdmin();
  const storeId = String(formData.get("storeId") ?? "");
  if (!UUID_RE.test(storeId)) return { error: "매장을 선택해 주세요." };
  const { data: store } = await supabaseAdmin.from("stores").select("id, name").eq("id", storeId).maybeSingle();
  if (!store) return { error: "매장을 찾을 수 없습니다." };
  if (!process.env.AUTH_SECRET) return { error: "초대 링크를 만들 수 없습니다(AUTH_SECRET 미설정)." };
  const { url, expiresAt } = inviteUrlFor(store.id);
  return { url, expiresAt, storeName: store.name };
}
