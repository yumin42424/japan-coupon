import { requireAdminPage } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import { RedeemForm } from "./redeem-form";
import { processRedeem } from "./actions";

// 아래 입력 폼은 매장 직원 화면(/staff/redeem)과 같이 쓰는 것이라, 폼 안의 문구는 사이트 언어 설정을 따른다.
export default async function AdminRedeemPage() {
  await requireAdminPage();
  return (
    <>
      <PageHeader
        title="쿠폰 사용 처리"
        description="회원의 마이페이지에 표시되는 쿠폰 코드를 입력하거나 QR 코드를 읽어 주세요. 관리자는 모든 매장의 쿠폰을 처리할 수 있습니다."
      />
      <div className="mt-6 max-w-md">
        <RedeemForm action={processRedeem} resetHref="/admin/redeem" />
      </div>
    </>
  );
}
