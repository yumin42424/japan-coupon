import type { Metadata } from "next";
import { Noto_Serif_KR, Zen_Old_Mincho } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import { Nav } from "@/components/nav";
import { Footer } from "@/components/footer";
import { PublicChrome } from "@/components/public-chrome";
import { getLocale, getT } from "@/i18n/server";
import { messagesFor } from "@/i18n/messages";
import { I18nProvider } from "@/i18n/client";

// 見出し用の明朝体（text-display / text-h1 / text-h2 と h1・h2 だけに使う）。
// 日本語Webフォントは字形ごとに100個以上のファイルに分割されていて、ウェイトを増やすほど
// 「ウェイト数 × ページで使う文字の分割数」だけダウンロードが増える（以前は本文+見出し合計で260ファイル/約3.3MB、
// モバイルのLCPが16〜20秒）。見出しだけ1ウェイトに絞り、本文は端末標準の日本語フォント(globals.css の --font-body)を使う。
const mincho = Zen_Old_Mincho({
  variable: "--font-mincho",
  subsets: ["latin"],
  weight: ["700"],
});

// 韓国語画面の見出し用。韓国語の文字を表示したときだけブラウザが取りに行くので、日本語の訪問者はダウンロードしない
// (preload もしない)。
const minchoKo = Noto_Serif_KR({
  variable: "--font-mincho-ko",
  subsets: ["latin"],
  weight: ["700"],
  preload: false,
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://japan-coupon-five.vercel.app";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    metadataBase: new URL(SITE_URL),
    // 広告のutmパラメータ等が付いたURLが別ページとして重複インデックスされないよう、各ページの正規URL(パラメータなし)を指定する。
    alternates: { canonical: "./" },
    title: {
      default: t("K-Coupon Japan | 韓国旅行がもっとお得になるクーポンサイト"),
      template: "%s | K-Coupon Japan",
    },
    description:
      t("日本人旅行者向けの韓国旅行クーポンサイト。明洞・弘大・江南・聖水など人気エリアに対応。現在は提携店舗のクーポンを準備中です。会員登録・利用は無料です。"),
    openGraph: {
      type: "website",
      locale: "ja_JP",
      siteName: "K-Coupon Japan",
      title: t("K-Coupon Japan | 韓国旅行がもっとお得になるクーポンサイト"),
      description: t("日本人旅行者向けの韓国旅行クーポンサイト。現在は提携店舗のクーポンを準備中です。"),
      images: [{ url: "/og.jpg", width: 1200, height: 630, alt: "K-Coupon Japan" }],
    },
    twitter: { card: "summary_large_image", images: ["/og.jpg"] },
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  return (
    <html
      lang={locale}
      className={`${mincho.variable} ${minchoKo.variable} h-full antialiased`}
    >
      {/* body가 flex 컬럼이라 mx-auto 가 붙은 <main>은 "내용 폭만큼"만 잡힌다 — 긴 한 줄 텍스트(truncate 등)가 있으면
          main이 화면보다 넓어져 모바일에서 가로 스크롤이 생기므로, main은 항상 가용 폭을 쓰도록(max-w 는 각 페이지가 지정) 고정한다. */}
      <body className="flex min-h-full flex-col pb-[var(--bottom-nav-h)] md:pb-0 [&>main]:w-full">
        <I18nProvider locale={locale} messages={messagesFor(locale)}>
          <PublicChrome>
            <Nav />
          </PublicChrome>
          {children}
          <PublicChrome>
            <Footer />
          </PublicChrome>
        </I18nProvider>
        <Analytics />
      </body>
    </html>
  );
}
