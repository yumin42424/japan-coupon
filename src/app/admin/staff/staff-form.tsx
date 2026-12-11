"use client";

import { useEffect, useRef } from "react";
import { Field } from "@/components/admin/field";
import { Notice } from "@/components/admin/notice";
import { useKeepForm } from "@/components/admin/use-keep-form";
import { addStaff, type StaffFormState } from "./actions";

const initialState: StaffFormState = {};

// 이미 가입한 회원을 이메일(또는 닉네임)로 찾아 매장 직원으로 직접 연결한다.
export function StaffForm({ stores }: { stores: { id: string; name: string }[] }) {
  const { state, pending, formProps } = useKeepForm(addStaff, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  const errorOf = (name: string) => (state.field === name ? state.error : undefined);
  const invalid = (name: string) =>
    state.field === name ? { "aria-invalid": true as const, "aria-describedby": `staff-${name}-error` } : {};

  // 등록에 성공했을 때만 입력칸을 비운다(오류일 때는 쓴 내용을 그대로 둔다).
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} {...formProps} className="mt-3 flex flex-col gap-4">
      <Field label="회원의 이메일 주소 (또는 닉네임)" htmlFor="staff-who" required error={errorOf("who")}>
        <input
          id="staff-who"
          type="text"
          name="who"
          required
          maxLength={100}
          autoComplete="off"
          className="field"
          {...invalid("who")}
        />
      </Field>

      <Field label="담당 매장" htmlFor="staff-storeId" required error={errorOf("storeId")}>
        <select id="staff-storeId" name="storeId" required defaultValue="" className="field" {...invalid("storeId")}>
          <option value="" disabled>
            매장을 선택하세요
          </option>
          {stores.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </Field>

      {state.error && !state.field && <Notice tone="error">{state.error}</Notice>}
      {state.ok && !pending && <Notice tone="success">{state.ok}</Notice>}

      <div>
        <button type="submit" disabled={pending} aria-busy={pending} className="btn btn-ink">
          {pending ? "등록 중…" : "직원으로 등록"}
        </button>
      </div>
    </form>
  );
}
