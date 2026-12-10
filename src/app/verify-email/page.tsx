import Link from "next/link";
import type { Metadata } from "next";
import { confirmEmail } from "./actions";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("メールアドレスの確認"),
  };
}

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; status?: string }>;
}) {
  const t = await getT();
  const { token, status } = await searchParams;
  const done = status === "done";
  // token이 있고 아직 결과(status)가 없으면 "확인 버튼" 화면, 그 외에는 결과 화면.
  const needsConfirm = !!token && !status;

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col justify-center px-5 py-16 sm:px-6">
      <p className="eyebrow text-primary">Email</p>
      {needsConfirm ? (
        <>
          <h1 className="text-h1 mt-2">{t("メールアドレスの確認")}</h1>
          <p className="mt-3 text-body text-muted">{t("下のボタンを押して、メールアドレスの確認を完了してください。")}</p>
          <form action={confirmEmail} className="mt-7">
            <input type="hidden" name="token" value={token} />
            <button type="submit" className="btn btn-primary btn-lg w-full sm:w-auto">
              {t("確認する")}
            </button>
          </form>
        </>
      ) : done ? (
        <>
          <h1 className="text-h1 mt-2">{t("確認できました")}</h1>
          <p className="mt-3 text-body text-muted">{t("メールアドレスの確認が完了しました。")}</p>
        </>
      ) : (
        <>
          <h1 className="text-h1 mt-2">{t("確認できませんでした")}</h1>
          <p className="mt-3 text-body text-muted">{t("リンクの有効期限が切れているか、すでに使用されています。")}</p>
        </>
      )}
      <div className="mt-6">
        <Link
          href="/mypage"
          className={needsConfirm ? "text-body font-bold text-muted underline underline-offset-4 hover:text-foreground" : "btn btn-primary"}
        >
          {t("マイページへ")}
        </Link>
      </div>
    </main>
  );
}
