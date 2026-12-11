import { requireAdminPage } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import { LandingPageForm } from "../landing-page-form";

export default async function NewLandingPagePage() {
  await requireAdminPage();
  return (
    <>
      <PageHeader
        title="랜딩 페이지 등록"
        description="광고마다 전용 페이지를 만듭니다. utm_source 를 적어 두면, 그 페이지에서 가입한 회원이 대시보드의 유입 경로에 그 값으로 집계됩니다."
        back={{ href: "/admin/landing-pages", label: "랜딩 페이지 목록" }}
      />
      <div className="mt-6">
        <LandingPageForm />
      </div>
    </>
  );
}
