import { ConfirmDeleteForm } from "@/components/confirm-delete-form";
import { deleteStore } from "./actions";

// returnTo: 지금 보고 있는 목록의 조건(검색어·필터·페이지). 삭제 뒤 같은 목록으로 돌아온다.
export function DeleteStoreButton({ storeId, returnTo }: { storeId: string; returnTo: string }) {
  return (
    <ConfirmDeleteForm
      action={deleteStore.bind(null, storeId, returnTo)}
      message={"이 매장을 삭제할까요?\n쿠폰 이용 이력이나 후기가 있으면, 기록을 지키기 위해 삭제하지 않고 비공개로 전환합니다."}
    />
  );
}
