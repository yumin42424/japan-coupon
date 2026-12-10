import type { Metadata } from "next";
import { todayKST } from "@/lib/date";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { PageHeader } from "@/components/page-header";
import { NearbyList } from "./nearby-list";
import { RealtimeHotspots } from "./hotspots";
import { getHotspots } from "@/lib/hotspots-data";
import { getT } from "@/i18n/server";
import { translateRows } from "@/i18n/content";
import { COUPON_TEXT } from "@/i18n/content-fields";

export type NearbyCoupon = {
  id: string;
  title: string;
  discount_info: string | null;
  member_only: boolean;
  stores: {
    id: string;
    name: string;
    category: string;
    area: string;
    latitude: number;
    longitude: number;
  };
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("現在地から探す"),
    description: t("位置情報を許可すると、近くのクーポンが近い順に表示されます。"),
  };
}

export default async function NearbyPage() {
  const t = await getT();
  const today = todayKST();

  const { data } = await supabaseAdmin
    .from("coupons")
    .select(
      "id, title, discount_info, member_only, stores!inner(id, name, category, area, latitude, longitude)"
    )
    .eq("is_active", true)
    .eq("stores.is_active", true)
    .eq("is_demo", false)
    .eq("stores.is_demo", false)
    .gte("valid_to", today)
    .not("stores.latitude", "is", null)
    .not("stores.longitude", "is", null);

  const coupons = await translateRows((data ?? []) as unknown as NearbyCoupon[], COUPON_TEXT);
  // 「いま人気のエリア」 첫 화면 값(이후 30초마다 브라우저가 /api/hotspots 로 갱신). 실패해도 페이지는 그대로 보인다.
  const hotspots = await getHotspots().catch(() => ({ window: "24h" as const, areas: [], stores: [], updatedAt: new Date().toISOString() }));

  return (
    <main>
      <PageHeader
        eyebrow="Nearby"
        title={t("現在地から探す")}
        lead={t("位置情報を許可すると、近くのクーポンが近い順に表示されます。")}
      />
      <div className="mx-auto max-w-6xl px-5 pb-10 sm:px-6 lg:pb-16">
        <RealtimeHotspots initial={hotspots} />
        <NearbyList coupons={coupons} />
      </div>
    </main>
  );
}
