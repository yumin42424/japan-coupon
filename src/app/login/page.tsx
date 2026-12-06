"use client";

import { useActionState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { login, type LoginState } from "./actions";
import { loginWithLine, loginWithGoogle } from "./oauth-actions";
import { SIGNUPS_ENABLED } from "@/lib/feature-flags";
import { useT } from "@/i18n/client";
import { InAppGoogleGuard } from "@/components/in-app-google-guard";

const initialState: LoginState = {};

export default function LoginPage() {
  const t = useT();
  const [state, formAction, pending] = useActionState(login, initialState);
  // LINE/Googleは新規会員登録なら同意チェックが必要なので、まだ登録していない
  // アカウントでここからログインしようとすると signIn コールバックが弾いて
  // ?error= 付きで戻ってくる。その場合だけ案内を出す。
  const searchParams = useSearchParams();
  const oauthError = searchParams.get("error");
  // 메일 확인 전의 비밀번호 계정에 Google을 연결하려 한 경우(auth.ts)는 따로 안내한다.
  const notLinked = oauthError === "OAuthAccountNotLinked";
  const hasOAuthError = oauthError !== null && !notLinked;
  const justReset = searchParams.get("reset") === "1";
  const callbackUrl = searchParams.get("callbackUrl") ?? undefined;
  const signupHref = callbackUrl ? `/signup?callbackUrl=${encodeURIComponent(callbackUrl)}` : "/signup";

  return (
    <main className="relative flex min-h-[calc(100vh-65px)] items-center justify-center px-6 py-12">
      <div className="relative w-full max-w-sm rounded-xl border border-border bg-card p-7 sm:p-8">
      <h1 className="text-h1 font-display tracking-tight">
        {t("ログイン")}
      </h1>

      {justReset && (
        <p className="mt-4 flex items-start gap-1.5 rounded-xl border border-success/30 bg-success/5 p-3 text-body text-success" role="status">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          {t("パスワードを更新しました。新しいパスワードでログインしてください。")}
        </p>
      )}

      {notLinked && (
        <p className="mt-4 flex items-start gap-1.5 rounded-xl border border-primary/30 bg-primary/5 p-3 text-body text-primary" role="alert">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {t("このメールアドレスは、メールアドレスとパスワードで登録されています。下のフォームからログインしてください。")}
        </p>
      )}

      {hasOAuthError && (
        <p className="mt-4 flex items-start gap-1.5 rounded-xl border border-primary/30 bg-primary/5 p-3 text-body text-primary" role="alert">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {t("ログインできませんでした。初めてご利用の方は")}
            <Link href={signupHref} className="font-semibold underline underline-offset-2">
              {t("無料会員登録")}
            </Link>
            {t("からお進みください。")}
          </span>
        </p>
      )}

      <form action={formAction} className="mt-8 flex flex-col gap-4">
        {callbackUrl && <input type="hidden" name="callbackUrl" value={callbackUrl} />}
        <label className="flex flex-col gap-1.5 text-body font-medium">
          <span className="flex items-center gap-1.5">
            {t("メールアドレス")}
          </span>
          <input
            type="email"
            name="email"
            required
            className="rounded-xl border border-border bg-card px-3.5 py-2.5 font-normal outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-body font-medium">
          <span className="flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1.5">
              {t("パスワード")}
            </span>
            <Link href="/forgot-password" className="text-caption font-medium text-muted underline underline-offset-2 hover:text-foreground">
              {t("お忘れですか？")}
            </Link>
          </span>
          <input
            type="password"
            name="password"
            required
            className="rounded-xl border border-border bg-card px-3.5 py-2.5 font-normal outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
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
          className="btn-glossy mt-2 rounded-lg px-4 py-3 text-body font-bold text-primary-foreground transition hover:brightness-105 active:scale-[0.99] disabled:opacity-50"
        >
          {pending ? t("ログイン中...") : t("ログイン")}
        </button>
      </form>

      {SIGNUPS_ENABLED && (
        <>
          <div className="mt-5 flex items-center gap-3 text-caption text-muted">
            <span className="h-px flex-1 bg-border" />
            {t("または")}
            <span className="h-px flex-1 bg-border" />
          </div>

          <div className="mt-5 flex flex-col gap-2.5">
            <form action={loginWithLine}>
              {callbackUrl && <input type="hidden" name="callbackUrl" value={callbackUrl} />}
              <button
                type="submit"
                className="w-full rounded-lg bg-[#06C755] px-4 py-3 text-body font-semibold text-white shadow-card transition hover:opacity-90"
              >
                {t("LINEでログイン")}
              </button>
            </form>
            <InAppGoogleGuard>
              <form action={loginWithGoogle}>
                {callbackUrl && <input type="hidden" name="callbackUrl" value={callbackUrl} />}
                <button
                  type="submit"
                  className="w-full rounded-lg border border-border bg-card px-4 py-3 text-body font-semibold text-foreground shadow-card transition hover:bg-background"
                >
                  {t("Googleでログイン")}
                </button>
              </form>
            </InAppGoogleGuard>
          </div>
        </>
      )}

      {SIGNUPS_ENABLED && (
        <p className="mt-6 text-center text-body text-muted">
          {t("アカウントをお持ちでないですか？")}{" "}
          <Link href={signupHref} className="font-medium text-primary underline underline-offset-4">
            {t("無料会員登録")}
          </Link>
        </p>
      )}
      </div>
    </main>
  );
}
