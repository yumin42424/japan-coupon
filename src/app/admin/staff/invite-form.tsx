"use client";

import { useState } from "react";
import { Field } from "@/components/admin/field";
import { Notice } from "@/components/admin/notice";
import { useKeepForm } from "@/components/admin/use-keep-form";
import { formatDateTimeKST } from "@/lib/date";
import { createInviteLink, type InviteState } from "./actions";

const initialState: InviteState = {};

// 매장을 골라 직원 초대 링크(48시간)를 만든다. 링크는 DB에 저장되지 않고 화면에만 나오므로 바로 복사해서 보낸다.
export function InviteForm({ stores }: { stores: { id: string; name: string }[] }) {
  const { state, pending, formProps } = useKeepForm(createInviteLink, initialState);
  const [copied, setCopied] = useState(false);

  return (
    <div className="mt-3 flex flex-col gap-4">
      <form {...formProps} className="flex flex-col gap-4">
        <Field label="매장" htmlFor="invite-storeId" required>
          <select id="invite-storeId" name="storeId" required defaultValue="" className="field">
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
        <div>
          <button type="submit" disabled={pending} aria-busy={pending} className="btn btn-primary">
            {pending ? "만드는 중…" : "초대 링크 만들기"}
          </button>
        </div>
      </form>

      {state.error && <Notice tone="error">{state.error}</Notice>}

      {state.url && (
        <div className="border border-border bg-background px-3 py-3" role="status">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-caption">
              <span className="font-bold">「{state.storeName}」</span> 초대 링크를 만들었습니다.{" "}
              <span className="text-muted">{state.expiresAt ? `${formatDateTimeKST(state.expiresAt)} 까지 유효` : ""}</span>
            </p>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(state.url ?? "");
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                } catch {
                  setCopied(false);
                }
              }}
              className="btn btn-quiet btn-sm"
            >
              {copied ? "복사했습니다" : "링크 복사"}
            </button>
          </div>
          <p className="mt-2 break-all font-mono text-label">{state.url}</p>
        </div>
      )}
    </div>
  );
}
