import { NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { getHotspots } from "@/lib/hotspots-data";

// 「いま人気のエリア」의 30초 자동 갱신용. 누구에게나 같은 공개 집계라서(개인 정보·위치 없음)
// CDN이 30초 동안 같은 응답을 나눠 주게 해서, 방문자가 많아도 DB 조회는 30초에 한 번 꼴로 끝나게 한다.
export async function GET() {
  try {
    const payload = await getHotspots();
    return NextResponse.json(payload, {
      headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=30" },
    });
  } catch (err) {
    Sentry.captureException(err, { tags: { area: "hotspots" } });
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
