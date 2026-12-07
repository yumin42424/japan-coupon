// 앱 안에 내장된 브라우저(웹뷰) 판정. Google은 웹뷰에서의 로그인을 막으므로(403 disallowed_useragent)
// 로그인·가입 화면이 이 값을 보고 Google 버튼 대신 안내를 보여 준다. 순수 함수라서 단위 테스트한다.
//   "line"    : LINE 앱 안 브라우저 — 주소에 openExternalBrowser=1 을 붙이면 기본 브라우저로 다시 열 수 있다
//   "kakao"   : 카카오톡 앱 안 브라우저 — kakaotalk://web/openExternal?url=... 로 기본 브라우저를 연다.
//               매장 직원 초대 링크는 대개 카카오톡으로 받으므로, 아이폰(UA에 "; wv)"가 없음)에서도 알아봐야 한다.
//   "webview" : Instagram·Facebook 앱 안 브라우저, 안드로이드 WebView("; wv)")
export type InAppBrowser = "line" | "kakao" | "webview" | null;

export function detectInAppBrowser(userAgent: string | null | undefined): InAppBrowser {
  const ua = userAgent ?? "";
  if (/\bLine\//i.test(ua)) return "line";
  if (/KAKAOTALK/i.test(ua)) return "kakao";
  if (/Instagram|FBAN|FBAV|FB_IAB|; wv\)/i.test(ua)) return "webview";
  return null;
}

// LINE 앱 안에서 연 현재 주소를, 기기 기본 브라우저로 다시 여는 주소로 바꾼다.
export function externalBrowserUrl(href: string): string {
  const url = new URL(href);
  url.searchParams.set("openExternalBrowser", "1");
  return url.toString();
}

// 앱 안 브라우저에서 "기본 브라우저로 다시 열기" 링크. 앱이 그런 기능을 주지 않으면 null(안내 문구만 보여 준다).
export function openInBrowserHref(kind: InAppBrowser, href: string): string | null {
  if (kind === "line") return externalBrowserUrl(href);
  if (kind === "kakao") return `kakaotalk://web/openExternal?url=${encodeURIComponent(href)}`;
  return null;
}
