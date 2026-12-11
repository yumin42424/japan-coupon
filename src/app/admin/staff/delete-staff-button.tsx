import { ConfirmDeleteForm } from "@/components/confirm-delete-form";
import { removeStaff } from "./actions";

// returnTo: 지금 보고 있는 목록의 조건(검색어·필터·페이지). 해제 뒤 같은 목록으로 돌아온다.
export function DeleteStaffButton({ userId, storeId, returnTo }: { userId: string; storeId: string; returnTo: string }) {
  return (
    <ConfirmDeleteForm
      action={removeStaff.bind(null, userId, storeId, returnTo)}
      label="연결 해제"
      message={"이 직원의 매장 연결을 해제할까요?\n회원 계정은 삭제되지 않습니다."}
    />
  );
}
