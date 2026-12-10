"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdmin } from "@/lib/admin";
import { pretranslate } from "@/i18n/content";

export type NoticeFormState = { error?: string };

export async function createNotice(
  _prevState: NoticeFormState,
  formData: FormData
): Promise<NoticeFormState> {
  await requireAdmin();

  const title = (formData.get("title") as string)?.trim();
  const body = (formData.get("body") as string)?.trim();

  if (!title) return { error: "タイトルを入力してください。" };
  if (!body) return { error: "本文を入力してください。" };
  if (title.length > 100) return { error: "タイトルは100文字以内で入力してください。" };
  if (body.length > 5000) return { error: "本文は5000文字以内で入力してください。" };

  const { error } = await supabaseAdmin.from("notices").insert({ title, body });

  if (error) {
    return { error: "登録に失敗しました。" };
  }

  pretranslate([title, body]);
  revalidatePath("/admin/notices");
  revalidatePath("/notices");
  return {};
}

export async function updateNotice(
  noticeId: string,
  _prevState: NoticeFormState,
  formData: FormData
): Promise<NoticeFormState> {
  await requireAdmin();

  const title = (formData.get("title") as string)?.trim();
  const body = (formData.get("body") as string)?.trim();

  if (!title) return { error: "タイトルを入力してください。" };
  if (!body) return { error: "本文を入力してください。" };
  if (title.length > 100) return { error: "タイトルは100文字以内で入力してください。" };
  if (body.length > 5000) return { error: "本文は5000文字以内で入力してください。" };

  const { error } = await supabaseAdmin
    .from("notices")
    .update({ title, body })
    .eq("id", noticeId);

  if (error) {
    return { error: "更新に失敗しました。" };
  }

  pretranslate([title, body]);
  revalidatePath("/admin/notices");
  revalidatePath("/notices");
  redirect("/admin/notices");
}

export async function deleteNotice(noticeId: string) {
  await requireAdmin();
  const { error } = await supabaseAdmin.from("notices").delete().eq("id", noticeId);
  if (error) Sentry.captureException(new Error(`notice delete failed (${error.code ?? "no-code"})`));
  revalidatePath("/admin/notices");
  revalidatePath("/notices");
}
