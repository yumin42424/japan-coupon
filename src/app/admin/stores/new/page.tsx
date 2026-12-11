import { requireAdminPage } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import { StoreForm } from "../store-form";

export default async function NewStorePage() {
  await requireAdminPage();
  return (
    <>
      <PageHeader
        title="매장 등록"
        description="매장 한 곳을 직접 입력해 등록합니다. 여러 곳을 한 번에 넣으려면 매장 일괄 등록을 이용하세요."
        back={{ href: "/admin/stores", label: "매장 목록" }}
      />
      <div className="mt-6">
        <StoreForm />
      </div>
    </>
  );
}
