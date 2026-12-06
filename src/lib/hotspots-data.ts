import "server-only";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { fetchAllRows } from "@/lib/fetch-all";
import { aggregateHotspots, chooseWindow, LIVE_WINDOW_MINUTES, type ActivityEvent, type HotspotsPayload } from "@/lib/hotspots";

type Row = {
  id: string;
  created_at: string;
  coupon_id: string;
  event_type: "view" | "issue" | "use";
  coupons: { stores: { id: string; name: string; area: string } | null } | null;
};

// 공개 중인 쿠폰의 조회·GET·사용 기록(데모·중지 제외). 손님 ID·위치는 읽지 않는다.
async function readActivity(sinceIso: string): Promise<(ActivityEvent & { createdAt: string })[]> {
  const rows = await fetchAllRows<Row>("hotspot activity", (from, to) =>
    supabaseAdmin
      .from("coupon_events")
      .select("id, created_at, coupon_id, event_type, coupons!inner(is_active, is_demo, stores!inner(id, name, area, is_active, is_demo))")
      .in("event_type", ["view", "issue", "use"])
      .gte("created_at", sinceIso)
      .eq("coupons.is_active", true)
      .eq("coupons.is_demo", false)
      .eq("coupons.stores.is_active", true)
      .eq("coupons.stores.is_demo", false)
      .order("id")
      .range(from, to) as unknown as PromiseLike<{ data: Row[] | null; error: { code?: string; message: string } | null }>
  );
  return rows
    .filter((r) => r.coupons?.stores)
    .map((r) => ({
      createdAt: r.created_at,
      couponId: r.coupon_id,
      storeId: r.coupons!.stores!.id,
      storeName: r.coupons!.stores!.name,
      area: r.coupons!.stores!.area,
      eventType: r.event_type,
    }));
}

// 24시간 기록을 한 번 읽고, 그중 최근 10분만 따로 고른다.
export async function getHotspots(): Promise<HotspotsPayload> {
  const now = Date.now();
  const lastDay = await readActivity(new Date(now - 24 * 60 * 60 * 1000).toISOString());
  const liveSince = new Date(now - LIVE_WINDOW_MINUTES * 60 * 1000).toISOString();
  const live = lastDay.filter((e) => e.createdAt >= liveSince);
  const window = chooseWindow(live.length);
  const { areas, stores } = aggregateHotspots(window === "live" ? live : lastDay);
  return { window, areas, stores, updatedAt: new Date(now).toISOString() };
}
