// 매장 직원 초대 링크의 토큰. 서명(HMAC-SHA256)과 만료 시각만으로 검증해서 DB 테이블이 필요 없다.
// 순수 함수(비밀값을 인자로 받음)라서 단위 테스트한다. (tsc로 이 파일만 컴파일하므로 "@/" 별칭 금지)
//
// 형식: <매장ID>.<만료(ms)>.<서명>   서명 = base64url(HMAC_SHA256(secret, "store-invite:<매장ID>.<만료>"))
// 링크가 새어 나가도 피해를 줄이도록 유효시간을 짧게(기본 48시간) 두고, 매장당 직원 수도 제한한다(호출하는 쪽).
import { createHmac, timingSafeEqual } from "crypto";

export const INVITE_TTL_MS = 48 * 60 * 60 * 1000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(`store-invite:${payload}`).digest("base64url");
}

export function createInviteToken(storeId: string, expiresAtMs: number, secret: string): string {
  if (!UUID_RE.test(storeId)) throw new Error("invalid store id");
  if (!secret) throw new Error("missing secret");
  const payload = `${storeId.toLowerCase()}.${Math.floor(expiresAtMs)}`;
  return `${payload}.${sign(payload, secret)}`;
}

export type InviteCheck = { ok: true; storeId: string; expiresAtMs: number } | { ok: false; reason: "invalid" | "expired" };

export function verifyInviteToken(token: unknown, nowMs: number, secret: string): InviteCheck {
  if (typeof token !== "string" || token.length > 200 || !secret) return { ok: false, reason: "invalid" };
  const parts = token.split(".");
  if (parts.length !== 3) return { ok: false, reason: "invalid" };
  const [storeId, expRaw, sig] = parts;
  if (!UUID_RE.test(storeId) || !/^\d{10,16}$/.test(expRaw)) return { ok: false, reason: "invalid" };
  const expected = Buffer.from(sign(`${storeId}.${expRaw}`, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { ok: false, reason: "invalid" };
  const expiresAtMs = Number(expRaw);
  if (nowMs > expiresAtMs) return { ok: false, reason: "expired" };
  return { ok: true, storeId, expiresAtMs };
}
