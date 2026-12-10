"use client";

import { useActionState } from "react";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { requestPasswordReset, type ForgotPasswordState } from "./actions";
import { useT } from "@/i18n/client";

const initialState: ForgotPasswordState = {};

export default function ForgotPasswordPage() {
  const t = useT();
  const [state, formAction, pending] = useActionState(requestPasswordReset, initialState);

  return (
    <main className="relative flex min-h-[70vh] items-center justify-center px-6 py-12">
      <div className="relative w-full max-w-sm border border-border bg-card p-7 sm:p-8">
        <h1 className="text-h1">
          {t("パスワード再設定")}
        </h1>
        <p className="mt-2 text-body text-muted">
          {t("ご登録のメールアドレスを入力してください。再設定用のリンクをお送りします。")}
        </p>

        {state.submitted ? (
          <p className="mt-6 border border-border bg-background p-4 text-body">
            {t("ご入力のメールアドレスが登録されている場合、再設定用のメールを送信しました。届かない場合は迷惑メールフォルダもご確認ください。")}
          </p>
        ) : (
          <form action={formAction} className="mt-8 flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-body font-medium">
              <span className="flex items-center gap-1.5">
                {t("メールアドレス")}
              </span>
              <input
                type="email"
                name="email"
                required
                className="field"
              />
            </label>

            {state.error && (
              <p className="flex items-center gap-1.5 text-body text-primary" role="alert">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {t(state.error)}
              </p>
            )}

            <button
              type="submit"
              disabled={pending}
              className="btn btn-primary mt-2"
            >
              {pending ? t("送信中...") : t("再設定メールを送る")}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-body text-muted">
          <Link href="/login" className="font-bold text-foreground underline underline-offset-4">
            {t("ログインに戻る")}
          </Link>
        </p>
      </div>
    </main>
  );
}
