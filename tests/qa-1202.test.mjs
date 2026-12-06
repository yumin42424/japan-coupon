// 2026-12-02 최종 점검에서 추가한 규칙들의 단위 테스트.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const date = require("../.test-build/date.js");
const { detectInAppBrowser, externalBrowserUrl } = require("../.test-build/in-app-browser.js");

const withNow = (utcMs, fn) => {
  const realNow = Date.now;
  Date.now = () => utcMs;
  try { return fn(); } finally { Date.now = realNow; }
};

test("coupon start date: usable from the start day itself, not the day before (KST)", () => {
  assert.equal(date.isBeforeStart("2026-12-10", "2026-12-09"), true);
  assert.equal(date.isBeforeStart("2026-12-10", "2026-12-10"), false);
  assert.equal(date.isBeforeStart("2026-12-10", "2026-12-11"), false);
  // 시작일이 비어 있으면 제한 없음
  assert.equal(date.isBeforeStart(null, "2026-12-09"), false);
  assert.equal(date.isBeforeStart(undefined, "2026-12-09"), false);
  assert.equal(date.isBeforeStart("", "2026-12-09"), false);
});

test("coupon start date: switches exactly at midnight in Korea/Japan (UTC+9)", () => {
  // 2026-12-09 23:59:59 KST = 2026-12-09 14:59:59 UTC → 아직 시작 전
  withNow(Date.UTC(2026, 11, 9, 14, 59, 59), () => {
    assert.equal(date.isBeforeStart("2026-12-10", date.todayKST()), true);
  });
  // 2026-12-10 00:00:00 KST = 2026-12-09 15:00:00 UTC → 시작
  withNow(Date.UTC(2026, 11, 9, 15, 0, 0), () => {
    assert.equal(date.isBeforeStart("2026-12-10", date.todayKST()), false);
  });
});

test("coupon end date: the last day is usable until 23:59 KST and expires at midnight", () => {
  // 앱·DB 모두 "valid_to < 오늘(KST)" 이면 만료로 본다
  const expired = (validTo) => validTo < date.todayKST();
  withNow(Date.UTC(2026, 11, 10, 14, 59, 59), () => assert.equal(expired("2026-12-10"), false)); // 12/10 23:59:59 KST
  withNow(Date.UTC(2026, 11, 10, 15, 0, 0), () => assert.equal(expired("2026-12-10"), true)); // 12/11 00:00:00 KST
});

test("in-app browser detection: LINE, Instagram/Facebook and Android WebView", () => {
  const lineIos =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.19.0";
  const lineAndroid =
    "Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 Line/14.19.1/IAB";
  const instagram =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.0";
  const androidWebView =
    "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36";
  assert.equal(detectInAppBrowser(lineIos), "line");
  assert.equal(detectInAppBrowser(lineAndroid), "line");
  assert.equal(detectInAppBrowser(instagram), "webview");
  assert.equal(detectInAppBrowser(androidWebView), "webview");
});

test("in-app browser detection: normal browsers are not flagged", () => {
  const safari =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
  const chromeAndroid =
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
  const chromeWin =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
  const edge =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0";
  for (const ua of [safari, chromeAndroid, chromeWin, edge, "", null, undefined]) {
    assert.equal(detectInAppBrowser(ua), null, String(ua));
  }
});

test("external browser link keeps the page and its query, and adds openExternalBrowser=1", () => {
  assert.equal(
    externalBrowserUrl("https://japan-coupon-five.vercel.app/login?callbackUrl=%2Fcoupons%2Fabc"),
    "https://japan-coupon-five.vercel.app/login?callbackUrl=%2Fcoupons%2Fabc&openExternalBrowser=1"
  );
  assert.equal(
    externalBrowserUrl("https://japan-coupon-five.vercel.app/signup?openExternalBrowser=0"),
    "https://japan-coupon-five.vercel.app/signup?openExternalBrowser=1"
  );
});

const { normalizeAcquisitionSource } = require("../.test-build/signup-schema.js");

test("social signup keeps the ad channel only when it is a safe token", () => {
  assert.equal(normalizeAcquisitionSource("instagram"), "instagram");
  assert.equal(normalizeAcquisitionSource(" x_2026-autumn "), "x_2026-autumn");
  for (const bad of ["direct", "", "   ", "インスタ", "a b", "a;drop", "<script>", "x".repeat(41), null, undefined, 42]) {
    assert.equal(normalizeAcquisitionSource(bad), null, String(bad));
  }
});
