"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LocateFixed, AlertCircle } from "lucide-react";
import { CATEGORIES, AREAS } from "@/lib/taxonomy";
import { distanceKm, formatDistance } from "@/lib/geo";
import { CouponCard } from "@/components/coupon-card";
import { EmptyState } from "@/components/empty-state";
import { KakaoMap } from "./kakao-map";
import type { NearbyCoupon } from "./page";
import { useT } from "@/i18n/client";

type Status = "loading" | "granted" | "denied" | "unsupported" | "error";

const STATUS_MESSAGE: Record<"denied" | "unsupported" | "error", string> = {
  denied: "位置情報の利用が許可されていません。ブラウザの設定から位置情報を許可してください。",
  unsupported: "このブラウザでは位置情報を利用できません。",
  error: "現在地を取得できませんでした。もう一度お試しください。",
};

export function NearbyList({ coupons }: { coupons: NearbyCoupon[] }) {
  const t = useT();
  // 서버 렌더링 시점엔 navigator가 없으므로, 하이드레이션 불일치를 피하기 위해
  // 초기 상태는 항상 "loading"으로 통일하고 실제 판단은 아래 effect에서만 한다.
  const [status, setStatus] = useState<Status>("loading");
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    if (!navigator.geolocation) {
      const timer = setTimeout(() => setStatus("unsupported"), 0);
      return () => clearTimeout(timer);
    }
    // getCurrentPosition의 timeout은 권한을 "허용한 뒤"부터만 잰다. 권한 창에 답하지 않거나
    // 일부 앱 내 브라우저처럼 창이 뜨지 않으면 콜백이 영영 오지 않아 "取得しています…"에 멈춘다.
    // 그래서 따로 15초 뒤에도 그대로면 오류 안내(지역·목록으로 찾기 링크)로 바꾼다. 나중에 위치가 오면 그대로 반영한다.
    const giveUp = setTimeout(() => setStatus((s) => (s === "loading" ? "error" : s)), 15000);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        clearTimeout(giveUp);
        setPos({ lat: p.coords.latitude, lng: p.coords.longitude });
        setStatus("granted");
      },
      (err) => {
        clearTimeout(giveUp);
        setStatus(err.code === err.PERMISSION_DENIED ? "denied" : "error");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
    return () => clearTimeout(giveUp);
  }, []);

  if (status === "loading") {
    return (
      <div className="mt-8 flex items-center gap-2 text-body text-muted">
        <LocateFixed className="h-4 w-4 animate-pulse" />
        {t("現在地を取得しています…")}
      </div>
    );
  }

  if (status === "denied" || status === "unsupported" || status === "error") {
    return (
      <div className="mt-8 rounded-2xl border border-dashed border-border py-10 text-center">
        <AlertCircle className="mx-auto h-6 w-6 text-muted" />
        <p className="mt-3 text-body text-muted">{t(STATUS_MESSAGE[status])}</p>
        <Link
          href="/coupons"
          className="mt-4 inline-block text-body font-medium text-primary underline underline-offset-4"
        >
          {t("カテゴリから探す")}
        </Link>
      </div>
    );
  }

  const withDistance = coupons
    .map((c) => ({
      ...c,
      distance: distanceKm(pos!.lat, pos!.lng, c.stores.latitude, c.stores.longitude),
    }))
    .sort((a, b) => a.distance - b.distance);

  // 일본 등 한국 밖에서 열면 가장 가까운 매장도 수백 km 떨어져 있다 — 빈 지도와 "1,000km" 카드만 보이지 않게 안내한다.
  const farFromKorea = withDistance.length > 0 && withDistance[0].distance > 100;

  return (
    <div className="mt-6">
      {farFromKorea ? (
        <div className="rounded-2xl border border-dashed border-border px-4 py-6 text-center">
          <AlertCircle className="mx-auto h-6 w-6 text-muted" />
          <p className="mt-2 text-body text-muted">
            {t("現在地が韓国から離れているようです（最も近いお店まで約{km}km）。韓国に到着したら、もう一度お試しください。", { km: Math.round(withDistance[0].distance).toLocaleString("en-US") })}
          </p>
        </div>
      ) : (
        <KakaoMap
          center={pos!}
          markers={withDistance.map((c) => ({
            lat: c.stores.latitude,
            lng: c.stores.longitude,
            label: c.stores.name,
          }))}
        />
      )}

      {withDistance.length === 0 ? (
        <div className="mt-4">
          <EmptyState message={t("近くにクーポンがありません。")} />
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {withDistance.map((coupon) => (
            <CouponCard
              key={coupon.id}
              href={`/coupons/${coupon.id}`}
              category={coupon.stores.category as (typeof CATEGORIES)[number]["value"]}
              area={coupon.stores.area as (typeof AREAS)[number]["value"]}
              storeName={coupon.stores.name}
              benefit={coupon.title}
              memberOnly={coupon.member_only}
              distance={formatDistance(coupon.distance)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
