// 앱 안에 내장된 브라우저(웹뷰) 판정. Google은 웹뷰에서의 로그인을 막으므로(403 disallowed_useragent)
// 로그인·가입 화면이 이 값을 보고 Google 버튼 대신 안내를 보여 준다. 순수 함수라서 단위 테스트한다.
//   "line"    : LINE 앱 안 브라우저 — 주소에 openExternalBrowser=1 을 붙이면 기본 브라우저로 다시 열 수 있다
//   "webview" : Instagram·Facebook 앱 안 브라우저, 안드로이드 WebView("; wv)")
export type InAppBrowser = "line" | "webview" | null;

export function detectInAppBrowser(userAgent: string | null | undefined): InAppBrowser {
  const ua = userAgent ?? "";
  if (/\bLine\//i.test(ua)) return "line";
  if (/Instagram|FBAN|FBAV|FB_IAB|; wv\)/i.test(ua)) return "webview";
  return null;
}

// LINE 앱 안에서 연 현재 주소를, 기기 기본 브라우저로 다시 여는 주소로 바꾼다.
export function externalBrowserUrl(href: string): string {
  const url = new URL(href);
  url.searchParams.set("openExternalBrowser", "1");
  return url.toString();
}
