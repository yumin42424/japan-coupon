// 매장용 화면·매장 일괄 등록·직원 초대 링크 규칙 시험.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const si = require("../.test-build/store-import.js");
const inv = require("../.test-build/invite-token.js");
const r = require("../.test-build/redemption.js");

const TODAY = "2026-12-06";
const block = `매장명: 서울○○피부과
업종: 피부과
지역: 압구정
주소: 서울 강남구 압구정로 1
구글지도 링크: https://www.google.com/maps/place/x/@37.5271,127.0284,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d37.52715!4d127.02851
영업시간: 10:00~19:00
예약 방법: 카카오톡
할인율: 10%
이용 조건: 시술 전 쿠폰 제시
일본어 대응: 예`;

test("store import: a filled template becomes a store + coupon draft (Korean names mapped)", () => {
  const d = si.parseStoreBlock(block, TODAY);
  assert.deepEqual(d.problems, []);
  assert.equal(d.name, "서울○○피부과");
  assert.equal(d.category, "medical"); // 피부과 → 美容医療・クリニック
  assert.equal(d.area, "gangnam"); // 압구정 → 江南
  assert.equal(d.discountPercent, 10);
  assert.equal(d.lineAvailable, true);
  assert.equal(d.latitude, 37.52715); // place pin (!3d!4d) beats the map centre (@)
  assert.equal(d.longitude, 127.02851);
  assert.equal(d.validTo, "2027-06-04"); // default: today + 180 days
  assert.ok(d.warnings.some((w) => w.includes("종료일")));
});

test("store import: missing or unknown fields are problems, template hints count as empty", () => {
  const d = si.parseStoreBlock("매장명: \n업종: (피부과 / 뷰티 / 카페)\n지역: 화성\n할인율: 200", TODAY);
  assert.ok(d.problems.some((p) => p.includes("매장명")));
  assert.ok(d.problems.some((p) => p.includes("업종이 없습니다")));
  assert.ok(d.problems.some((p) => p.includes("지역을 알 수 없습니다")));
  assert.ok(d.problems.some((p) => p.includes("할인율")));
});

test("store import: blocks split on ---, duplicates flagged, limits enforced", () => {
  const two = `${block}\n---\n${block.replace("서울○○피부과", "명동카페").replace("피부과", "카페").replace("압구정", "명동")}`;
  const ok = si.parseStoreImport(two, TODAY);
  assert.equal(ok.drafts.length, 2);
  assert.equal(ok.drafts[1].category, "cafe");
  assert.equal(ok.drafts[1].area, "myeongdong");
  const dup = si.parseStoreImport(`${block}\n---\n${block}`, TODAY);
  assert.ok(dup.drafts.every((d) => d.problems.some((p) => p.includes("같은 매장명"))));
  assert.ok(si.parseStoreImport("아무 내용", TODAY).error);
  assert.ok(si.parseStoreImport(Array(31).fill(block).join("\n---\n"), TODAY).error);
});

test("store import: end date, quantity and coordinates text", () => {
  const d = si.parseStoreBlock(`${block}\n종료일: 2027.3.31\n선착순: 100장\n좌표: 37.5600, 126.9850`, TODAY);
  assert.equal(d.validTo, "2027-03-31");
  assert.equal(d.quantityLimit, 100);
  assert.equal(d.latitude, 37.56); // explicit coordinates win over the map link
  assert.ok(si.parseStoreBlock(`${block}\n종료일: 2026-01-01`, TODAY).problems.some((p) => p.includes("오늘보다 앞")));
  assert.equal(si.parseCoordsText("126.98, 37.56"), null); // swapped lat/lng is outside Korea
});

test("map links: only https Google Maps hosts are followed; coordinates parsed from final URLs", () => {
  assert.equal(si.isAllowedMapUrl("https://maps.app.goo.gl/AbCdEf"), true);
  assert.equal(si.isAllowedMapUrl("https://www.google.com/maps/place/x"), true);
  assert.equal(si.isAllowedMapUrl("https://www.google.com/search?q=x"), false);
  assert.equal(si.isAllowedMapUrl("http://maps.app.goo.gl/AbCdEf"), false);
  assert.equal(si.isAllowedMapUrl("https://evil.example/maps"), false);
  assert.equal(si.isAllowedMapUrl("https://169.254.169.254/latest"), false);
  assert.deepEqual(si.coordsFromMapUrl("https://www.google.com/maps/@37.5,127.0,15z"), { lat: 37.5, lng: 127 });
  assert.deepEqual(si.coordsFromMapUrl("https://maps.google.com/?q=37.55,126.99"), { lat: 37.55, lng: 126.99 });
  assert.equal(si.coordsFromMapUrl("https://www.google.com/maps/@35.68,139.76,15z"), null); // Tokyo is not a Korean store
});

test("coupon text comes only from the discount rate", () => {
  assert.deepEqual(si.couponTextFor(10), { title: "お会計10%OFF", discountInfo: "お会計金額から10%割引" });
});

test("invite token: valid within 48h, rejected when expired, tampered or signed with another secret", () => {
  const store = "11111111-2222-4333-8444-555555555555";
  const now = Date.UTC(2026, 11, 6);
  const token = inv.createInviteToken(store, now + inv.INVITE_TTL_MS, "secret-a");
  assert.deepEqual(inv.verifyInviteToken(token, now, "secret-a"), { ok: true, storeId: store, expiresAtMs: now + inv.INVITE_TTL_MS });
  assert.deepEqual(inv.verifyInviteToken(token, now + inv.INVITE_TTL_MS + 1, "secret-a"), { ok: false, reason: "expired" });
  assert.deepEqual(inv.verifyInviteToken(token, now, "secret-b"), { ok: false, reason: "invalid" });
  const otherStore = token.replace("11111111", "99999999");
  assert.deepEqual(inv.verifyInviteToken(otherStore, now, "secret-a"), { ok: false, reason: "invalid" });
  const longer = token.replace(/\.(\d+)\./, (_, exp) => `.${Number(exp) + 86400000}.`);
  assert.deepEqual(inv.verifyInviteToken(longer, now, "secret-a"), { ok: false, reason: "invalid" });
  for (const bad of ["", "a.b.c", null, 42, "x".repeat(300)]) assert.equal(inv.verifyInviteToken(bad, now, "secret-a").ok, false);
  assert.equal(inv.verifyInviteToken(token, now, "").ok, false);
  assert.throws(() => inv.createInviteToken("not-a-uuid", now, "s"));
});

test("daily sales are grouped by the Korean day, newest first", () => {
  const out = r.dailySales([
    { createdAt: "2026-12-05T15:30:00Z", paid: 45000 }, // 12/6 00:30 KST
    { createdAt: "2026-12-06T02:00:00Z", paid: 9000 }, // 12/6 11:00 KST
    { createdAt: "2026-12-05T14:00:00Z", paid: null }, // 12/5 23:00 KST
  ]);
  assert.deepEqual(out, [
    { day: "2026-12-06", uses: 2, paid: 54000 },
    { day: "2026-12-05", uses: 1, paid: 0 },
  ]);
  assert.equal(r.dayKST("2026-12-05T15:00:00Z"), "2026-12-06");
});

const cr = require("../.test-build/community-rules.js");

test("reports: reasons, detail clean-up and grouping by most reported", () => {
  assert.equal(cr.isReportReason("spam"), true);
  for (const bad of ["boring", "", null, 1]) assert.equal(cr.isReportReason(bad), false);
  assert.equal(cr.cleanReportDetail("  spam link  "), "spam link");
  assert.equal(cr.cleanReportDetail("   "), null);
  assert.equal(cr.cleanReportDetail("x".repeat(600)).length, 500);
  const g = cr.groupReports([
    { target_type: "post", target_id: "a", reason: "spam", detail: null, created_at: "2026-12-07T01:00:00Z" },
    { target_type: "comment", target_id: "b", reason: "other", detail: "rude", created_at: "2026-12-07T03:00:00Z" },
    { target_type: "post", target_id: "a", reason: "inappropriate", detail: "ad", created_at: "2026-12-07T02:00:00Z" },
  ]);
  assert.deepEqual(g.map((x) => [x.targetType, x.targetId, x.count]), [["post", "a", 2], ["comment", "b", 1]]);
  assert.deepEqual(g[0].reasons, { spam: 1, inappropriate: 1 });
  assert.equal(g[0].latest, "2026-12-07T02:00:00Z");
  assert.deepEqual(g[1].details, ["rude"]);
});
