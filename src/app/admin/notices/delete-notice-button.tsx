import { ConfirmDeleteForm } from "@/components/confirm-delete-form";
import { deleteNotice } from "./actions";

// returnTo: 지금 보고 있는 목록의 조건(검색어·필터·페이지). 삭제 뒤 같은 목록으로 돌아온다.
export function DeleteNoticeButton({ noticeId, returnTo }: { noticeId: string; returnTo: string }) {
  return (
    <ConfirmDeleteForm
      action={deleteNotice.bind(null, noticeId, returnTo)}
      message={"이 공지를 삭제할까요?\n삭제하면 되돌릴 수 없습니다."}
    />
  );
}
