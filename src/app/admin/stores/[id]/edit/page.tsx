import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdminPage } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import { Notice } from "@/components/admin/notice";
import { EditStoreForm } from "./edit-store-form";

export default async function EditStorePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdminPage();
  const { id } = await params;

  const { data: store, error } = await supabaseAdmin
    .from("stores")
    .select(
      "id, name, category, area, line_available, popular_with_japanese, is_active, address, business_hours, reservation_info, latitude, longitude"
    )
    .eq("id", id)
    .maybeSingle();

  // 형식이 틀린 ID(22P02)는 없는 매장으로 본다. 그 밖의 읽기 실패는 "없음"이 아니라 오류로 알린다.
  const loadFailed = !!error && error.code !== "22P02";
  if (!store && !loadFailed) notFound();

  return (
    <>
      <PageHeader title="매장 수정" back={{ href: "/admin/stores", label: "매장 목록" }} />
      <div className="mt-6">
        {loadFailed || !store ? (
          <Notice tone="error">매장 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</Notice>
        ) : (
          <EditStoreForm store={store} />
        )}
      </div>
    </>
  );
}
