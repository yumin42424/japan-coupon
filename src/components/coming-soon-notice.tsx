import Link from "next/link";
import { getT } from "@/i18n/server";

// 公開されたクーポンが一つもないとき(提携店舗の確保前)だけ表示するお知らせ。実際にはないクーポン・店舗を
// あるように見せず、今できること(会員登録/関心エリアの設定/ご利用ガイド)だけを案内する。
// 見た目: 墨色の枠1本。左に見出し、右に説明とボタン（スマホでは縦に並ぶ）。
export async function ComingSoonNotice({ loggedIn }: { loggedIn: boolean }) {
  const t = await getT();
  return (
    <div className="border border-foreground bg-card p-5 sm:p-7 lg:grid lg:grid-cols-12 lg:gap-10 lg:p-9">
      <div className="lg:col-span-5">
        <p className="eyebrow text-primary">Notice</p>
        <p className="font-display mt-2 text-h2">{t("クーポンは現在準備中です")}</p>
      </div>
      <div className="mt-3 lg:col-span-7 lg:mt-0">
        <p className="text-body text-foreground/85">{t("提携店舗の準備ができ次第、順次公開します。")}</p>
        <p className="mt-2 text-caption text-muted">
          {t("LINEでログインして関心エリアを設定しておくと、新しいお店が登録されたときにお知らせします（通知の受け取りに同意された方のみ）。")}
        </p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <Link href={loggedIn ? "/onboarding" : "/signup"} className="btn btn-primary">
            {loggedIn ? t("関心エリアを設定する") : t("無料会員登録")}
          </Link>
          <Link href="/guide" className="btn btn-outline">
            {t("ご利用ガイドを見る")}
          </Link>
        </div>
      </div>
    </div>
  );
}
