"use client";

import { useSyncExternalStore } from "react";
import { ExternalLink } from "lucide-react";
import { useT } from "@/i18n/client";
import { detectInAppBrowser, openInBrowserHref, type InAppBrowser } from "@/lib/in-app-browser";

// Google은 앱 안에 내장된 브라우저(웹뷰)에서의 로그인을 막는다(403 disallowed_useragent).
// LINE·카카오톡·Instagram 등에서 링크를 연 사람이 Google 버튼을 누르면 Google 오류 화면만 보게 되므로,
// 그런 환경에서는 버튼 대신 안내를 보여 준다. LINE·카카오톡은 기기의 기본 브라우저로 다시 여는 링크를 함께 준다.
const noopSubscribe = () => () => {};

// 브라우저에서만 판정한다(서버 렌더링과 첫 하이드레이션에서는 null).
export function useInAppBrowser(): InAppBrowser {
  return useSyncExternalStore(
    noopSubscribe,
    () => detectInAppBrowser(navigator.userAgent),
    () => null
  );
}

export function OpenInBrowserLink({ kind }: { kind: InAppBrowser }) {
  const t = useT();
  const href = typeof window === "undefined" ? null : openInBrowserHref(kind, window.location.href);
  if (!href) return null;
  return (
    <a href={href} className="mt-1.5 inline-flex items-center gap-1 font-semibold text-primary underline underline-offset-4">
      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
      {t("ブラウザで開く")}
    </a>
  );
}

export function InAppGoogleGuard({ children }: { children: React.ReactNode }) {
  const t = useT();
  const inApp = useInAppBrowser();

  if (!inApp) return <>{children}</>;

  return (
    <div className="rounded-lg border border-border bg-card px-4 py-3 text-caption text-muted">
      <p>
        {inApp === "line"
          ? t("LINEアプリ内のブラウザではGoogleでログインできません。")
          : t("アプリ内のブラウザではGoogleでログインできません。SafariやChromeで開いてください。")}
      </p>
      <OpenInBrowserLink kind={inApp} />
    </div>
  );
}
