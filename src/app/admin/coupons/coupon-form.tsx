"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { RequiredNote } from "@/components/admin/field";
import { Notice } from "@/components/admin/notice";
import { useKeepForm } from "@/components/admin/use-keep-form";
import { createCoupon, type CouponFormState } from "./actions";
import { CouponFields, type StoreOption } from "./coupon-fields";

const initialState: CouponFormState = {};

export function CouponForm({ stores }: { stores: StoreOption[] }) {
  const { state, pending, formProps } = useKeepForm(createCoupon, initialState);
  const formRef = useRef<HTMLFormElement>(null);

  // 등록에 성공했을 때만 입력칸을 비운다(오류일 때는 쓴 내용을 그대로 둔다).
  useEffect(() => {
    if (state.saved) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} {...formProps} className="flex max-w-3xl flex-col gap-5">
      <CouponFields stores={stores} error={state.error} errorField={state.field} />

      {state.error && <Notice tone="error">{state.error}</Notice>}
      {/* 성공 안내도 오류와 같이 누른 버튼 바로 위에 둔다(폼 맨 위에 두면 긴 폼에서는 화면 밖이다). */}
      {state.saved && !pending && (
        <Notice tone="success">
          {state.saved === "hidden"
            ? "비공개로 등록했습니다. 내용을 확인한 뒤 쿠폰 목록의 수정 화면에서 공개해 주세요. "
            : "등록하고 바로 공개했습니다. "}
          <Link href="/admin/coupons" className="underline underline-offset-4">
            쿠폰 목록 보기
          </Link>
        </Notice>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
        <button type="submit" disabled={pending} aria-busy={pending} className="btn btn-primary">
          {pending ? "등록 중…" : "쿠폰 등록"}
        </button>
        <Link href="/admin/coupons" className="btn btn-quiet">
          목록으로
        </Link>
        <RequiredNote />
      </div>
    </form>
  );
}
