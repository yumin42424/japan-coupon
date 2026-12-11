"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdmin } from "@/lib/admin";
import { pretranslate } from "@/i18n/content";
import { listHref, safeReturnParams } from "../_lib/list";

// field: 오류가 난 입력칸의 name, saved: 방금 등록에 성공했는지
export type NoticeFormState = { error?: string; field?: string; saved?: boolean };

// 삭제 뒤 돌아갈 공지 목록의 조건으로 허용하는 주소 값
const LIST_KEYS = ["q", "status", "sort", "page"] as const;

function checkNotice(title: string, body: string): NoticeFormState | null {
  if (!title) return { error: "제목을 입력해 주세요.", field: "title" };
  if (!body) return { error: "본문을 입력해 주세요.", field: "body" };
  if (title.length > 100) return { error: "제목은 100자 이내로 입력해 주세요.", field: "title" };
  if (body.length > 5000) return { error: "본문은 5000자 이내로 입력해 주세요.", field: "body" };
  return null;
}

export async function createNotice(
  _prevState: NoticeFormState,
  formData: FormData
): Promise<NoticeFormState> {
  await requireAdmin();

  const title = (formData.get("title") as string)?.trim();
  const body = (formData.get("body") as string)?.trim();

  const invalid = checkNotice(title, body);
  if (invalid) return invalid;

  const { error } = await supabaseAdmin.from("notices").insert({ title, body });

  if (error) {
    return { error: "등록하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }

  pretranslate([title, body]);
  revalidatePath("/admin/notices");
  revalidatePath("/notices");
  return { saved: true };
}

export async function updateNotice(
  noticeId: string,
  _prevState: NoticeFormState,
  formData: FormData
): Promise<NoticeFormState> {
  await requireAdmin();

  const title = (formData.get("title") as string)?.trim();
  const body = (formData.get("body") as string)?.trim();

  const invalid = checkNotice(title, body);
  if (invalid) return invalid;

  const { error } = await supabaseAdmin
    .from("notices")
    .update({ title, body })
    .eq("id", noticeId);

  if (error) {
    return { error: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }

  pretranslate([title, body]);
  revalidatePath("/admin/notices");
  revalidatePath("/notices");
  redirect("/admin/notices?notice=updated");
}

// returnTo: 삭제를 누른 목록의 조건(검색어·필터·페이지). 처리 뒤 같은 목록으로 돌아가 결과를 알려 준다.
export async function deleteNotice(noticeId: string, returnTo: string) {
  await requireAdmin();
  const { error } = await supabaseAdmin.from("notices").delete().eq("id", noticeId);
  if (error) Sentry.captureException(new Error(`notice delete failed (${error.code ?? "no-code"})`));
  revalidatePath("/admin/notices");
  revalidatePath("/notices");
  redirect(listHref("/admin/notices", { ...safeReturnParams(returnTo, LIST_KEYS), notice: error ? "delete_failed" : "deleted" }));
}
