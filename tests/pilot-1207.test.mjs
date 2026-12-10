// 2026-12-07 시범 운영에서 찾은 문제의 재발 방지 시험.
//
// coupon_events 는 users 를 두 번 참조한다(user_id = 손님, redeemed_by = 사용 처리한 사람).
// 이 테이블을 읽으면서 users(...) 를 힌트 없이 끼워 읽으면 PostgREST 가 어느 관계인지 몰라 조회가 통째로 실패한다
// (PGRST201). 시범에서 실제로 모든 쿠폰 코드가 「コードが見つかりません」이 됐다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

function sourceFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...sourceFiles(p));
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

// coupon_events 는 users 를 두 번 가리킨다(user_id, redeemed_by). users(...) 뿐 아니라 users!inner(...) · users!left(...) 처럼
// 조인 방식만 적은 것도 관계가 모호해 PGRST201 이 난다(2026-12-10 운영 DB 로 확인, 만료 임박 알림이 이 때문에 멈춰 있었다).
const AMBIGUOUS_USERS = /(^|[\s,:(])users\s*(!(inner|left)\s*)?\(/;

// .from("coupon_events") 다음에 오는 첫 .select("...") 의 컬럼 문자열을 모은다.
function couponEventSelects(src) {
  const found = [];
  const re = /\.from\("coupon_events"\)\s*\.select\(\s*(["'`])([\s\S]*?)\1/g;
  let m;
  while ((m = re.exec(src))) found.push(m[2]);
  return found;
}

test("coupon_events reads never embed users without saying which relationship", () => {
  const offenders = [];
  for (const file of sourceFiles("src")) {
    for (const cols of couponEventSelects(readFileSync(file, "utf8"))) {
      // users(...) 나 별칭:users(...) 는 금지, users!user_id(...) 처럼 관계를 밝힌 것은 허용
      if (AMBIGUOUS_USERS.test(cols)) offenders.push(`${file}: ${cols}`);
    }
  }
  assert.deepEqual(offenders, []);
});

test("the checker itself catches the pattern that broke redeem", () => {
  const bad = `supabaseAdmin.from("coupon_events").select("id, user_id, coupons(title), users(nickname)")`;
  const ok = `supabaseAdmin.from("coupon_events").select("id, user_id, buyer:users!user_id(nickname)")`;
  assert.equal(couponEventSelects(bad).some((c) => AMBIGUOUS_USERS.test(c)), true);
  assert.equal(couponEventSelects(ok).some((c) => AMBIGUOUS_USERS.test(c)), false);
  const joinOnly = `supabaseAdmin.from("coupon_events").select("id, users!inner(line_user_id)")`;
  const hinted = `supabaseAdmin.from("coupon_events").select("id, users!user_id!inner(line_user_id)")`;
  assert.equal(couponEventSelects(joinOnly).some((c) => AMBIGUOUS_USERS.test(c)), true);
  assert.equal(couponEventSelects(hinted).some((c) => AMBIGUOUS_USERS.test(c)), false);
});

test("redeem lookup reads the buyer's nickname separately and reports query errors", () => {
  const src = readFileSync("src/app/admin/redeem/actions.ts", "utf8");
  assert.match(src, /from\("users"\)\.select\("nickname"\)\.eq\("id", issue\.user_id\)/);
  assert.match(src, /redeem lookup failed/);
});

// ── 매장 직원은 초대 링크를 대개 카카오톡으로 받는다 ──────────────────────────────
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { detectInAppBrowser, openInBrowserHref } = require("../.test-build/in-app-browser.js");

test("KakaoTalk's in-app browser is recognised on iPhone and Android", () => {
  const kakaoIos =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 10.9.0";
  const kakaoAndroid =
    "Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 KAKAOTALK 10.9.0";
  assert.equal(detectInAppBrowser(kakaoIos), "kakao");
  assert.equal(detectInAppBrowser(kakaoAndroid), "kakao");
});

test("open-in-browser link: LINE adds openExternalBrowser=1, KakaoTalk uses its openExternal scheme, others have none", () => {
  const page = "https://japan-coupon-five.vercel.app/staff/join?token=a.b.c";
  assert.equal(openInBrowserHref("line", page), page + "&openExternalBrowser=1");
  assert.equal(openInBrowserHref("kakao", page), "kakaotalk://web/openExternal?url=" + encodeURIComponent(page));
  assert.equal(openInBrowserHref("webview", page), null);
  assert.equal(openInBrowserHref(null, page), null);
});

test("the QR scanner offers the open-in-browser link when the camera fails inside LINE or KakaoTalk", () => {
  const src = readFileSync("src/components/qr-scanner.tsx", "utf8");
  assert.match(src, /useInAppBrowser\(\)/);
  assert.match(src, /inApp === "line" \|\| inApp === "kakao"/);
  assert.match(src, /<OpenInBrowserLink kind=\{inApp\} \/>/);
});

test("category photos are labelled as illustrations on coupon cards and the coupon page", () => {
  for (const file of ["src/components/coupon-card.tsx", "src/app/coupons/[id]/page.tsx"]) {
    assert.match(readFileSync(file, "utf8"), /t\("写真はイメージです"\)/, file);
  }
});

test("Vercel functions run in Tokyo, next to the Supabase database", () => {
  const config = JSON.parse(readFileSync("vercel.json", "utf8"));
  assert.deepEqual(config.regions, ["hnd1"]);
});
