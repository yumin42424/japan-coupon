// 2026-12-06 미팅 후속 기능(결제 금액 기록·커뮤니티·실시간 인기 지역)의 규칙 시험.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const r = require("../.test-build/redemption.js");
const c = require("../.test-build/community-rules.js");
const h = require("../.test-build/hotspots.js");

test("bill input: commas, won signs and spaces are accepted; junk and out-of-range are not", () => {
  assert.equal(r.parseKrw("50,000"), 50000);
  assert.equal(r.parseKrw(" ₩12000 "), 12000);
  assert.equal(r.parseKrw("8000원"), 8000);
  assert.equal(r.parseKrw(""), null);
  assert.equal(r.parseKrw(null), null);
  for (const bad of ["abc", "-100", "12.5", "0", "100000001", "1e5", {}]) assert.equal(r.parseKrw(bad), undefined, String(bad));
});

test("discount: percent of the bill, rounded down to the won, paid = bill - discount", () => {
  assert.deepEqual(r.computeRedemptionAmounts("50000", 10), { ok: true, amounts: { bill: 50000, discount: 5000, paid: 45000 } });
  assert.deepEqual(r.computeRedemptionAmounts("12345", 15), { ok: true, amounts: { bill: 12345, discount: 1851, paid: 10494 } });
  assert.deepEqual(r.computeRedemptionAmounts("9999", 100), { ok: true, amounts: { bill: 9999, discount: 9999, paid: 0 } });
});

test("amount is required for percent coupons and optional otherwise", () => {
  assert.deepEqual(r.computeRedemptionAmounts("", 10), { ok: false, reason: "amount_required" });
  assert.deepEqual(r.computeRedemptionAmounts("", null), { ok: true, amounts: null });
  assert.deepEqual(r.computeRedemptionAmounts("30000", null), { ok: true, amounts: { bill: 30000, discount: 0, paid: 30000 } });
  assert.deepEqual(r.computeRedemptionAmounts("x", 10), { ok: false, reason: "amount_invalid" });
  // 잘못된 할인율 값은 "할인율 없음"으로 본다
  for (const bad of [0, 101, 5.5, "10", -1]) assert.equal(r.normalizePercent(bad), null, String(bad));
});

test("sales summary: per store, rows without amounts count as uses only, sorted by payment", () => {
  const rows = [
    { storeId: "a", storeName: "A", bill: 50000, discount: 5000, paid: 45000 },
    { storeId: "a", storeName: "A", bill: null, discount: null, paid: null },
    { storeId: "b", storeName: "B", bill: 100000, discount: 10000, paid: 90000 },
  ];
  const out = r.summarizeSales(rows);
  assert.equal(out[0].storeId, "b");
  assert.deepEqual(out[1], { storeId: "a", storeName: "A", uses: 2, usesWithAmount: 1, bill: 50000, discount: 5000, paid: 45000 });
});

test("month bucket is the Korean month (UTC+9)", () => {
  assert.equal(r.monthKST("2026-11-30T15:00:00Z"), "2026-12"); // 12/1 00:00 KST
  assert.equal(r.monthKST("2026-11-30T14:59:59Z"), "2026-11");
});

test("votes: pressing the same button again cancels, the other button switches", () => {
  assert.equal(c.nextVote(null, 1), 1);
  assert.equal(c.nextVote(1, 1), null);
  assert.equal(c.nextVote(1, -1), -1);
  assert.equal(c.nextVote(-1, -1), null);
  assert.equal(c.isVoteValue(1), true);
  for (const bad of [0, 2, "1", null]) assert.equal(c.isVoteValue(bad), false);
});

test("best post: at least 10 likes and more likes than dislikes", () => {
  assert.equal(c.isBestPost({ up: 10, down: 0 }), true);
  assert.equal(c.isBestPost({ up: 9, down: 0 }), false);
  assert.equal(c.isBestPost({ up: 10, down: 10 }), false);
});

test("popular sort: score, then likes, then newest; new sort: newest first", () => {
  const posts = [
    { id: "old-popular", created_at: "2026-12-01", votes: { up: 5, down: 0 } },
    { id: "new-zero", created_at: "2026-12-05", votes: { up: 0, down: 0 } },
    { id: "tie-more-likes", created_at: "2026-12-02", votes: { up: 7, down: 2 } },
    { id: "tie-newer", created_at: "2026-12-03", votes: { up: 5, down: 0 } },
  ];
  assert.deepEqual(c.sortPosts(posts, "popular").map((p) => p.id), ["tie-more-likes", "tie-newer", "old-popular", "new-zero"]);
  assert.deepEqual(c.sortPosts(posts, "new").map((p) => p.id), ["new-zero", "tie-newer", "tie-more-likes", "old-popular"]);
  assert.equal(c.parsePostSort("popular"), "popular");
  assert.equal(c.parsePostSort("x"), "new");
});

test("vote counting and comment checks", () => {
  const counts = c.countVotes([{ post_id: "p", value: 1 }, { post_id: "p", value: -1 }, { post_id: "p", value: 1 }, { post_id: "q", value: 1 }]);
  assert.deepEqual(counts.get("p"), { up: 2, down: 1 });
  assert.deepEqual(c.checkComment("  hi  "), { ok: true, body: "hi" });
  assert.deepEqual(c.checkComment("   "), { ok: false, error: "empty" });
  assert.deepEqual(c.checkComment("x".repeat(1001)), { ok: false, error: "too_long" });
});

test("hotspots: GET and use weigh more than views; areas and stores are ranked", () => {
  const ev = (storeId, area, eventType) => ({ couponId: `c-${storeId}`, storeId, storeName: storeId.toUpperCase(), area, eventType });
  const out = h.aggregateHotspots([
    ev("a", "myeongdong", "view"), ev("a", "myeongdong", "view"), ev("a", "myeongdong", "view"),
    ev("b", "seongsu", "use"),
    ev("c", "myeongdong", "issue"),
  ]);
  assert.equal(out.total, 5);
  assert.deepEqual(out.stores.map((s) => s.storeId), ["b", "a", "c"]); // use(5) > 3 views(3) = issue(3), tie -> more events first
  assert.deepEqual(out.areas.map((a) => [a.area, a.events]), [["myeongdong", 4], ["seongsu", 1]]);
});

test("hotspots: live window when there is any activity in the last 10 minutes, otherwise 24 hours", () => {
  assert.equal(h.chooseWindow(1), "live");
  assert.equal(h.chooseWindow(0), "24h");
  assert.equal(h.LIVE_WINDOW_MINUTES, 10);
});
