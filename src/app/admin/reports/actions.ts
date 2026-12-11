"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdmin } from "@/lib/admin";
import { forgetTranslations } from "@/i18n/content";
import { deleteCommentCascade, deletePostCascade } from "@/lib/community";
import { listHref, safeReturnParams } from "../_lib/list";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isType = (v: string): v is "post" | "comment" => v === "post" || v === "comment";

// 처리 뒤 돌아갈 신고 목록의 조건으로 허용하는 주소 값
const LIST_KEYS = ["q", "type", "reason", "sort", "page"] as const;

// 신고된 글·댓글 삭제(사진·번역 캐시·신고 기록까지 정리 — 게시판의 삭제와 같은 함수).
// returnTo: 처리를 누른 목록의 조건. 처리 뒤 같은 목록으로 돌아가 결과를 알려 준다.
export async function deleteReported(targetType: string, targetId: string, returnTo: string) {
  await requireAdmin();
  if (!isType(targetType) || !UUID_RE.test(targetId)) return;
  const deleted =
    targetType === "post"
      ? await deletePostCascade(targetId, forgetTranslations)
      : await deleteCommentCascade(targetId, forgetTranslations);
  revalidatePath("/admin/reports");
  revalidatePath("/board");
  redirect(listHref("/admin/reports", { ...safeReturnParams(returnTo, LIST_KEYS), notice: deleted ? "deleted" : "delete_failed" }));
}

// 문제 없음: 그 대상의 신고만 지운다(글·댓글은 그대로).
export async function dismissReports(targetType: string, targetId: string, returnTo: string) {
  await requireAdmin();
  if (!isType(targetType) || !UUID_RE.test(targetId)) return;
  const { error } = await supabaseAdmin.from("post_reports").delete().eq("target_type", targetType).eq("target_id", targetId);
  revalidatePath("/admin/reports");
  redirect(listHref("/admin/reports", { ...safeReturnParams(returnTo, LIST_KEYS), notice: error ? "dismiss_failed" : "dismissed" }));
}
