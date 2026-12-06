"use client";

import { useActionState, useState } from "react";
import { AlertCircle, ClipboardCopy, Link2 } from "lucide-react";
import { createInviteLink, type InviteState } from "./actions";
import { formatDateTimeKST } from "@/lib/date";

const initialState: InviteState = {};

export function InviteForm({ stores }: { stores: { id: string; name: string }[] }) {
  const [state, formAction, pending] = useActionState(createInviteLink, initialState);
  const [copied, setCopied] = useState(false);

  return (
    <div className="mt-3 flex flex-col gap-3">
      <form action={formAction} className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-[12rem] flex-1 flex-col gap-1 text-body font-medium">
          店舗
          <select name="storeId" required defaultValue="" className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary">
            <option value="" disabled>
              選択してください
            </option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          disabled={pending}
          className="btn-glossy inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-body font-bold text-primary-foreground transition hover:brightness-105 disabled:opacity-50"
        >
          <Link2 className="h-4 w-4" aria-hidden="true" />
          招待リンクを作る
        </button>
      </form>
      {state.error && (
        <p className="flex items-center gap-1.5 text-body text-primary" role="alert">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {state.error}
        </p>
      )}
      {state.url && (
        <div className="rounded-lg border border-border bg-background p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-caption text-muted">
              「{state.storeName}」 ・ {state.expiresAt ? formatDateTimeKST(state.expiresAt) : ""} まで有効
            </span>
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
              className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-caption font-medium text-muted hover:text-foreground"
            >
              <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />
              {copied ? "コピーしました" : "コピー"}
            </button>
          </div>
          <p className="mt-1 break-all font-mono text-label">{state.url}</p>
        </div>
      )}
    </div>
  );
}
