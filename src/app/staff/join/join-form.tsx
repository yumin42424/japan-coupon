"use client";

import { useActionState } from "react";
import { AlertCircle, UserPlus } from "lucide-react";
import { joinStore, type JoinState } from "./actions";
import { useT } from "@/i18n/client";

const initialState: JoinState = {};

export function JoinForm({ token }: { token: string }) {
  const t = useT();
  const [state, formAction, pending] = useActionState(joinStore.bind(null, token), initialState);
  return (
    <form action={formAction} className="mt-5 flex flex-col gap-3">
      {state.error && (
        <p className="flex items-center gap-1.5 text-body text-primary" role="alert">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {t(state.error)}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="btn-glossy flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-body font-bold text-primary-foreground transition hover:brightness-105 disabled:opacity-50"
      >
        <UserPlus className="h-4 w-4" aria-hidden="true" />
        {t("この店舗のスタッフとして参加する")}
      </button>
    </form>
  );
}
