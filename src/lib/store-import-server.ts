import "server-only";
import { coordsFromMapUrl, isAllowedMapUrl } from "@/lib/store-import";
import { createInviteToken, INVITE_TTL_MS, verifyInviteToken } from "@/lib/invite-token";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://japan-coupon-five.vercel.app";

// 구글 지도 짧은 링크(maps.app.goo.gl/…)는 좌표가 주소에 없어서, 리다이렉트를 따라가 최종 주소에서 좌표를 읽는다.
// 따라가는 곳은 구글 지도 도메인뿐(isAllowedMapUrl)이고, 최대 4번·5초까지만 — 서버가 임의 주소로 요청을 보내지 않게 한다.
export async function resolveMapCoords(url: string): Promise<{ lat: number; lng: number } | null> {
  let current = url;
  for (let hop = 0; hop < 5; hop++) {
    const direct = coordsFromMapUrl(current);
    if (direct) return direct;
    if (!isAllowedMapUrl(current) || hop === 4) return null;
    let res: Response;
    try {
      res = await fetch(current, {
        redirect: "manual",
        signal: AbortSignal.timeout(5000),
        headers: { "User-Agent": "Mozilla/5.0 (compatible; K-Coupon store import)" },
      });
    } catch {
      return null;
    }
    const location = res.headers.get("location");
    if (!location || res.status < 300 || res.status >= 400) return null;
    const next = new URL(location, current).toString();
    // 동의 화면(consent.google.com) 등으로 넘어가면 따라가지 않고, 넘겨받은 주소 안에서 좌표를 찾는다
    const inNext = coordsFromMapUrl(next);
    if (inNext) return inNext;
    current = next;
  }
  return null;
}

// 매장 직원 초대 링크(48시간). AUTH_SECRET 으로 서명하므로 링크를 위조할 수 없다.
export function inviteUrlFor(storeId: string, now = Date.now()): { url: string; expiresAt: string } {
  const secret = process.env.AUTH_SECRET ?? "";
  const expiresAtMs = now + INVITE_TTL_MS;
  const token = createInviteToken(storeId, expiresAtMs, secret);
  return { url: `${SITE_URL}/staff/join?token=${encodeURIComponent(token)}`, expiresAt: new Date(expiresAtMs).toISOString() };
}

// 초대 토큰 확인(지금 시각·AUTH_SECRET 기준). 화면과 액션이 같은 규칙을 쓴다.
export function checkInvite(token: unknown) {
  return verifyInviteToken(token, Date.now(), process.env.AUTH_SECRET ?? "");
}
