import Link from "next/link";
import { getT } from "@/i18n/server";

export default async function NotFound() {
  const t = await getT();
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col justify-center px-5 py-16 sm:px-6">
      <p className="eyebrow text-primary">404 Not Found</p>
      <h1 className="text-h1 mt-2">{t("ページが見つかりませんでした")}</h1>
      <p className="mt-3 text-body text-muted">{t("お探しのページは、削除されたか、URLが正しくない可能性があります。")}</p>
      <div className="mt-7 flex flex-col gap-2 sm:flex-row">
        <Link href="/coupons" className="btn btn-primary">
          {t("クーポンを探す")}
        </Link>
        <Link href="/" className="btn btn-outline">
          {t("トップページへ")}
        </Link>
      </div>
    </main>
  );
}
