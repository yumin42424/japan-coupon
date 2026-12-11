import { ConfirmDeleteForm } from "@/components/confirm-delete-form";
import { deleteCoupon } from "./actions";

// returnTo: 지금 보고 있는 목록의 조건(검색어·필터·페이지). 삭제 뒤 같은 목록으로 돌아온다.
export function DeleteCouponButton({ couponId, returnTo }: { couponId: string; returnTo: string }) {
  return (
    <ConfirmDeleteForm
      action={deleteCoupon.bind(null, couponId, returnTo)}
      message={"이 쿠폰을 삭제할까요?\n회원이 받았거나 사용한 이력이 있으면, 기록을 지키기 위해 삭제하지 않고 비공개로 전환합니다."}
    />
  );
}
