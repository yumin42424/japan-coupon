"use client";

import Link from "next/link";
import { RequiredNote } from "@/components/admin/field";
import { Notice } from "@/components/admin/notice";
import { useKeepForm } from "@/components/admin/use-keep-form";
import { updateCoupon, type CouponFormState } from "../../actions";
import { CouponFields, type CouponValues, type StoreOption } from "../../coupon-fields";

const initialState: CouponFormState = {};

// 저장에 성공하면 서버가 쿠폰 목록으로 보내고, 목록 위에 "저장했습니다" 안내가 나온다.
export function EditCouponForm({ coupon, stores }: { coupon: CouponValues & { id: string }; stores: StoreOption[] }) {
  const updateWithId = updateCoupon.bind(null, coupon.id);
  const { state, pending, formProps } = useKeepForm(updateWithId, initialState);

  return (
    <form {...formProps} className="flex max-w-3xl flex-col gap-5">
      <CouponFields stores={stores} coupon={coupon} error={state.error} errorField={state.field} />

      {state.error && <Notice tone="error">{state.error}</Notice>}

      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
        <button type="submit" disabled={pending} aria-busy={pending} className="btn btn-primary">
          {pending ? "저장 중…" : "저장"}
        </button>
        <Link href="/admin/coupons" className="btn btn-quiet">
          취소
        </Link>
        <RequiredNote />
      </div>
    </form>
  );
}
