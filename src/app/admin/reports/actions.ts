"use server";

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdmin } from "@/lib/admin";
import { forgetTranslations } from "@/i18n/content";
import { deleteCommentCascade, deletePostCascade } from "@/lib/community";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isType = (v: string): v is "post" | "comment" => v === "post" || v === "comment";

// 신고된 글·댓글 삭제(사진·번역 캐시·신고 기록까지 정리 — 게시판의 삭제와 같은 함수).
export async function deleteReported(targetType: string, targetId: string) {
  await requireAdmin();
  if (!isType(targetType) || !UUID_RE.test(targetId)) return;
  if (targetType === "post") await deletePostCascade(targetId, forgetTranslations);
  else await deleteCommentCascade(targetId, forgetTranslations);
  revalidatePath("/admin/reports");
  revalidatePath("/board");
}

// 문제 없음: 그 대상의 신고만 지운다(글·댓글은 그대로).
export async function dismissReports(targetType: string, targetId: string) {
  await requireAdmin();
  if (!isType(targetType) || !UUID_RE.test(targetId)) return;
  await supabaseAdmin.from("post_reports").delete().eq("target_type", targetType).eq("target_id", targetId);
  revalidatePath("/admin/reports");
}
