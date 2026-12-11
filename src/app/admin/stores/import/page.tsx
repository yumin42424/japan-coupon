import { requireAdminPage } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import { ImportForm } from "./import-form";

// 매장 일괄 등록.
export default async function StoreImportPage() {
  await requireAdminPage();
  return (
    <>
      <PageHeader
        title="매장 일괄 등록"
        description="매장이 양식에 채워 보낸 내용을 붙여 넣으면 매장과 '전체 n% 할인' 쿠폰을 한 번에 비공개로 만들고, 매장 직원 초대 링크까지 만들어 줍니다."
        back={{ href: "/admin/stores", label: "매장 목록" }}
      />
      <div className="mt-6 max-w-4xl">
        <ImportForm />
      </div>
    </>
  );
}
