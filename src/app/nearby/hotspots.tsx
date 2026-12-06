"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Flame } from "lucide-react";
import { AREAS } from "@/lib/taxonomy";
import type { HotspotsPayload } from "@/lib/hotspots";
import { useT } from "@/i18n/client";

const REFRESH_MS = 30_000;

// 「いま人気のエリア」: 손님 위치가 아니라, 최근 10분 동안 쿠폰 조회·GET·사용이 몰린 매장의 위치로 보여 준다.
// 처음 값은 서버가 그려서 넘겨주고, 화면이 보이는 동안 30초마다 /api/hotspots 에서 새로 받아 온다.
export function RealtimeHotspots({ initial }: { initial: HotspotsPayload }) {
  const t = useT();
  const [data, setData] = useState(initial);

  useEffect(() => {
    let stopped = false;
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/hotspots", { cache: "no-store" });
        if (!res.ok) return;
        const next = (await res.json()) as HotspotsPayload;
        if (!stopped && Array.isArray(next.areas)) setData(next);
      } catch {
        // 일시적인 네트워크 오류는 다음 주기에 다시 시도한다(지금 보이는 값은 그대로 둔다).
      }
    };
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  const areaName = (value: string) => AREAS.find((a) => a.value === value)?.ja ?? value;
  const updated = new Date(new Date(data.updatedAt).getTime() + 9 * 60 * 60 * 1000).toISOString().slice(11, 16);

  return (
    <section className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-card" aria-live="polite">
      <h2 className="flex flex-wrap items-center gap-x-1.5 text-h3">
        <Flame className="h-5 w-5 text-orange-500" aria-hidden="true" />
        {t("いま人気のエリア")}
        <span className="text-caption font-normal text-muted">
          {data.window === "live" ? t("（リアルタイム・直近10分）") : t("（直近24時間）")}
        </span>
      </h2>
      <p className="mt-1 text-caption text-muted">
        {t("クーポンの閲覧・GET・利用の数から表示しています。皆さんの位置情報は使っていません。")}
        {" "}
        {t("{time}更新・30秒ごとに自動更新", { time: updated })}
      </p>
      {data.areas.length === 0 ? (
        <p className="mt-3 text-body text-muted">{t("まだデータがありません。クーポンの公開後に表示されます。")}</p>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {data.areas.map((a, i) => (
              <Link
                key={a.area}
                href={`/areas/${a.area}`}
                className={`flex items-center gap-1 rounded-full px-3 py-1 text-caption font-medium transition ${
                  i === 0 ? "bg-orange-500 text-white" : "border border-border bg-background text-foreground hover:border-primary/40"
                }`}
              >
                {t(areaName(a.area))}
                <span className={i === 0 ? "text-white/85" : "text-muted"}>{t("{n}件の反応", { n: a.events })}</span>
              </Link>
            ))}
          </div>
          <ol className="mt-4 flex flex-col gap-1.5">
            {data.stores.map((s, i) => (
              <li key={s.storeId}>
                <Link
                  href={`/coupons/${s.couponId}`}
                  className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-body transition hover:bg-background"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="w-5 shrink-0 text-center font-bold text-orange-500">{i + 1}</span>
                    <span className="truncate font-medium">{s.storeName}</span>
                    <span className="shrink-0 text-caption text-muted">{t(areaName(s.area))}</span>
                  </span>
                  <span className="shrink-0 text-caption text-muted">{t("{n}件の反応", { n: s.events })}</span>
                </Link>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
