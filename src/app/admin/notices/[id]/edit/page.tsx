import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdminPage } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import { Notice } from "@/components/admin/notice";
import { NoticeForm } from "../../notice-form";

export default async function EditNoticePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdminPage();
  const { id } = await params;

  const { data: notice, error } = await supabaseAdmin
    .from("notices")
    .select("id, title, body")
    .eq("id", id)
    .maybeSingle();

  // 형식이 틀린 ID(22P02)는 없는 공지로 본다. 그 밖의 읽기 실패는 "없음"이 아니라 오류로 알린다.
  const loadFailed = !!error && error.code !== "22P02";
  if (!notice && !loadFailed) notFound();

  return (
    <>
      <PageHeader title="공지 수정" back={{ href: "/admin/notices", label: "공지 목록" }} />
      <div className="mt-6">
        {loadFailed || !notice ? (
          <Notice tone="error">공지 내용을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</Notice>
        ) : (
          <NoticeForm notice={notice} />
        )}
      </div>
    </>
  );
}
