// "지금 사람들이 몰리는 곳" 집계 규칙. 순수 함수라서 단위 테스트한다. (tsc로 이 파일만 컴파일하므로 "@/" 별칭 금지)
//
// 손님의 위치는 쓰지 않는다. 대신 최근 일정 시간 동안 쿠폰이 조회·GET·사용된 기록을 "그 매장이 있는 곳"으로 모아서,
// 어느 지역·매장에 관심이 몰리는지 보여 준다(개인 위치정보를 수집·저장하지 않으므로 위치정보법상 신고·동의 대상이 아니다).

export type ActivityEvent = {
  couponId: string;
  storeId: string;
  storeName: string;
  area: string;
  eventType: "view" | "issue" | "use";
};

export type HotStore = { storeId: string; storeName: string; area: string; couponId: string; events: number; score: number };
export type HotArea = { area: string; events: number; score: number };

// GET·사용은 조회보다 강한 관심이라 가중치를 둔다(정렬에만 쓰고, 화면에는 건수를 보여 준다).
const WEIGHT: Record<ActivityEvent["eventType"], number> = { view: 1, issue: 3, use: 5 };

export function aggregateHotspots(events: ActivityEvent[], limitStores = 5): { areas: HotArea[]; stores: HotStore[]; total: number } {
  const stores = new Map<string, HotStore>();
  const areas = new Map<string, HotArea>();
  for (const e of events) {
    const w = WEIGHT[e.eventType] ?? 0;
    if (!w) continue;
    const s = stores.get(e.storeId) ?? { storeId: e.storeId, storeName: e.storeName, area: e.area, couponId: e.couponId, events: 0, score: 0 };
    s.events += 1;
    s.score += w;
    stores.set(e.storeId, s);
    const a = areas.get(e.area) ?? { area: e.area, events: 0, score: 0 };
    a.events += 1;
    a.score += w;
    areas.set(e.area, a);
  }
  const byScore = <T extends { score: number; events: number }>(x: T, y: T) => y.score - x.score || y.events - x.events;
  return {
    areas: [...areas.values()].sort((x, y) => byScore(x, y) || x.area.localeCompare(y.area)),
    stores: [...stores.values()].sort((x, y) => byScore(x, y) || x.storeName.localeCompare(y.storeName)).slice(0, limitStores),
    total: events.length,
  };
}

// "실시간"은 최근 10분. 10분 안에 기록이 하나도 없으면(초기·심야) 최근 24시간으로 넓혀서 보여 주고, 화면에 어느 쪽인지 표시한다.
export const LIVE_WINDOW_MINUTES = 10;
export function chooseWindow(liveCount: number): "live" | "24h" {
  return liveCount > 0 ? "live" : "24h";
}

export type HotspotsPayload = {
  window: "live" | "24h";
  areas: HotArea[];
  stores: HotStore[];
  updatedAt: string;
};
