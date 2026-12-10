"use client";

import { useT } from "@/i18n/client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT();
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col justify-center px-5 py-16 sm:px-6">
      <p className="eyebrow text-primary">Error</p>
      <h1 className="text-h1 mt-2">{t("エラーが発生しました")}</h1>
      <p className="mt-3 text-body text-muted">{t("一時的な問題が発生しました。もう一度お試しください。")}</p>
      <div className="mt-7">
        <button type="button" onClick={() => reset()} className="btn btn-primary">
          {t("再読み込み")}
        </button>
      </div>
    </main>
  );
}
