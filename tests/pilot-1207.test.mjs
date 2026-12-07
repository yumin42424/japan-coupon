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
      if (/(^|[\s,:(])users\s*\(/.test(cols)) offenders.push(`${file}: ${cols}`);
    }
  }
  assert.deepEqual(offenders, []);
});

test("the checker itself catches the pattern that broke redeem", () => {
  const bad = `supabaseAdmin.from("coupon_events").select("id, user_id, coupons(title), users(nickname)")`;
  const ok = `supabaseAdmin.from("coupon_events").select("id, user_id, buyer:users!user_id(nickname)")`;
  assert.equal(couponEventSelects(bad).some((c) => /(^|[\s,:(])users\s*\(/.test(c)), true);
  assert.equal(couponEventSelects(ok).some((c) => /(^|[\s,:(])users\s*\(/.test(c)), false);
});

test("redeem lookup reads the buyer's nickname separately and reports query errors", () => {
  const src = readFileSync("src/app/admin/redeem/actions.ts", "utf8");
  assert.match(src, /from\("users"\)\.select\("nickname"\)\.eq\("id", issue\.user_id\)/);
  assert.match(src, /redeem lookup failed/);
});
