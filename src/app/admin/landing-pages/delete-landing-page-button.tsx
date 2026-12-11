import { ConfirmDeleteForm } from "@/components/confirm-delete-form";
import { deleteLandingPage } from "./actions";

// returnTo: 지금 보고 있는 목록의 조건(검색어·필터·페이지). 삭제 뒤 같은 목록으로 돌아온다.
export function DeleteLandingPageButton({ id, returnTo }: { id: string; returnTo: string }) {
  return (
    <ConfirmDeleteForm
      action={deleteLandingPage.bind(null, id, returnTo)}
      message={"이 랜딩 페이지를 삭제할까요?\n삭제하면 이 주소로 들어오는 광고 링크가 열리지 않습니다."}
    />
  );
}
