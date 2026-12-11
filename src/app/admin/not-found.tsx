import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";

// 관리자 영역 안에서 없는 항목을 열었을 때(지워진 쿠폰·매장의 수정 주소, 잘못된 주소 등).
// 이 파일이 없으면 사이트 공통 404(일본어, 고객용 버튼)가 화면 전체를 차지해 관리자 메뉴가 사라진다.
export default function AdminNotFound() {
  return (
    <>
      <PageHeader
        title="찾을 수 없습니다"
        description="이미 삭제되었거나 주소가 잘못되었습니다. 왼쪽(또는 위쪽) 메뉴의 목록에서 다시 찾아 주세요."
      />
      <p className="mt-6">
        <Link href="/admin" className="btn btn-outline">
          대시보드로
        </Link>
      </p>
    </>
  );
}
