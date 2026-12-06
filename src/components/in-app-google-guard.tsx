"use client";

import { useSyncExternalStore } from "react";
import { ExternalLink } from "lucide-react";
import { useT } from "@/i18n/client";
import { detectInAppBrowser, externalBrowserUrl } from "@/lib/in-app-browser";

// Google은 앱 안에 내장된 브라우저(웹뷰)에서의 로그인을 막는다(403 disallowed_useragent).
// LINE·Instagram 등에서 링크를 연 손님이 Google 버튼을 누르면 Google 오류 화면만 보게 되므로,
// 그런 환경에서는 버튼 대신 안내를 보여 준다. LINE은 주소에 openExternalBrowser=1 을 붙이면
// 기기의 기본 브라우저로 다시 열어 준다(LINE 공식 기능).
const noopSubscribe = () => () => {};

export function InAppGoogleGuard({ children }: { children: React.ReactNode }) {
  const t = useT();
  // 서버 렌더링과 첫 하이드레이션에서는 항상 버튼을 그리고(null), 브라우저에서만 판정을 바꾼다.
  const inApp = useSyncExternalStore(
    noopSubscribe,
    () => detectInAppBrowser(navigator.userAgent),
    () => null
  );

  if (!inApp) return <>{children}</>;

  if (inApp === "line") {
    return (
      <div className="rounded-lg border border-border bg-card px-4 py-3 text-caption text-muted">
        <p>{t("LINEアプリ内のブラウザではGoogleでログインできません。")}</p>
        <a
          href={externalBrowserUrl(window.location.href)}
          className="mt-1.5 inline-flex items-center gap-1 font-semibold text-primary underline underline-offset-4"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          {t("ブラウザで開く")}
        </a>
      </div>
    );
  }

  return (
    <p className="rounded-lg border border-border bg-card px-4 py-3 text-caption text-muted">
      {t("アプリ内のブラウザではGoogleでログインできません。SafariやChromeで開いてください。")}
    </p>
  );
}
