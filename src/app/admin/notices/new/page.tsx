import { requireAdminPage } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import { NoticeForm } from "../notice-form";

export default async function NewNoticePage() {
  await requireAdminPage();
  return (
    <>
      <PageHeader
        title="공지 등록"
        description="제목과 본문은 고객 화면의 공지에 그대로 나갑니다."
        back={{ href: "/admin/notices", label: "공지 목록" }}
      />
      <div className="mt-6">
        <NoticeForm />
      </div>
    </>
  );
}
