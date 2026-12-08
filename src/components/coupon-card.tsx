"use client";

import Image from "next/image";
import Link from "next/link";
import { Flame, Lock, Timer, LocateFixed, Star, Users } from "lucide-react";
import { CATEGORIES, AREAS, type CategoryValue, type AreaValue } from "@/lib/taxonomy";
import { CATEGORY_IMAGES } from "@/lib/taxonomy-images";
import { useT } from "@/i18n/client";

export type CouponCardProps = {
  href: string;
  category: CategoryValue;
  area?: AreaValue;
  storeName: string;
  /** クーポンのタイトル/割引内容 — カード内で最も目立たせる要素 */
  benefit: string;
  discountRate?: number | null;
  memberOnly?: boolean;
  popularWithJapanese?: boolean;
  urgent?: boolean;
  daysLeft?: number;
  /** 수량 제한이 있는 쿠폰만 전달 — remaining 0이면 '配布終了' */
  stock?: { remaining: number };
  /** /nearby でのみ使用 */
  distance?: string;
  /** レビューの平均評価 — 実データがある店舗のみ渡す */
  rating?: { avg: number; count: number };
  className?: string;
};

/**
 * サイト全体のクーポンカードの唯一の実装。
 * ホーム・クーポン一覧・エリア・おすすめ・現在地から、すべてここを共有する。
 */
export function CouponCard({
  href,
  category,
  area,
  storeName,
  benefit,
  discountRate,
  memberOnly,
  popularWithJapanese,
  urgent,
  daysLeft,
  stock,
  distance,
  rating,
  className,
}: CouponCardProps) {
  const t = useT();
  const categoryInfo = CATEGORIES.find((c) => c.value === category);
  const areaInfo = area ? AREAS.find((a) => a.value === area) : undefined;
  const image = CATEGORY_IMAGES[category];

  return (
    <Link
      href={href}
      className={`group block overflow-hidden rounded-xl border border-border bg-card transition-[transform,box-shadow,border-color] duration-200 ease-out hover:border-foreground/25 active:scale-[0.99] md:hover:-translate-y-0.5 md:hover:shadow-elevated motion-reduce:transform-none ${className ?? ""}`}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-background-alt">
        {image && (
          <Image
            src={image}
            alt=""
            fill
            sizes="(min-width: 1024px) 320px, (min-width: 640px) 45vw, 90vw"
            className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:group-hover:scale-100"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/30 via-black/0 to-black/0" />
        {/* 카테고리 사진(그 매장의 실제 사진이 아님)이라는 표시 */}
        {image && <span className="absolute bottom-1.5 right-2 text-label text-white/80">{t("写真はイメージです")}</span>}
        {(urgent || memberOnly || stock) && (
          <div className="absolute right-2.5 top-2.5 flex flex-col items-end gap-1">
            {urgent && daysLeft != null && (
              <span className="flex items-center gap-0.5 rounded-full bg-primary px-1.5 py-0.5 text-label font-bold text-primary-foreground">
                <Timer className="h-2.5 w-2.5" />
                {daysLeft <= 0 ? t("本日締切") : t("あと{daysLeft}日", { daysLeft })}
              </span>
            )}
            {stock && (
              <span
                className={`flex items-center gap-0.5 rounded-full bg-white/90 px-1.5 py-0.5 text-label font-bold ${
                  stock.remaining === 0 ? "text-muted" : "text-primary"
                }`}
              >
                <Users className="h-2.5 w-2.5" />
                {stock.remaining === 0 ? t("配布終了") : t("残り{remaining}枚", { remaining: stock.remaining })}
              </span>
            )}
            {memberOnly && (
              <span className="flex items-center gap-0.5 rounded-full bg-white/90 px-1.5 py-0.5 text-label font-semibold text-primary">
                <Lock className="h-2.5 w-2.5" />
                {t("会員限定")}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="p-3.5">
        <p className="flex items-center gap-1 text-caption text-muted">
          <span className="min-w-0 truncate">
            {t(categoryInfo?.ja)}
            {areaInfo && ` · ${t(areaInfo.ja)}`}
          </span>
          {rating && (
            <span className="flex shrink-0 items-center gap-0.5 font-semibold text-foreground">
              <Star className="h-3 w-3 text-primary" fill="currentColor" strokeWidth={0} />
              {rating.avg.toFixed(1)}
            </span>
          )}
          {distance && (
            <span className="ml-auto flex shrink-0 items-center gap-0.5 font-semibold text-primary">
              <LocateFixed className="h-3 w-3" />
              {distance}
            </span>
          )}
        </p>
        <p className="mt-1 flex items-center gap-1 truncate text-caption font-medium text-foreground/70">
          {storeName}
          {popularWithJapanese && <Flame className="h-3 w-3 shrink-0 text-orange-500" />}
        </p>
        <p className="mt-0.5 line-clamp-2 text-h3 font-extrabold leading-snug text-primary">
          {benefit}
        </p>
        {discountRate != null && (
          <span className="mt-1.5 inline-block rounded-full bg-primary/10 px-2 py-0.5 text-caption font-bold text-primary">
            -{discountRate}%
          </span>
        )}
      </div>
    </Link>
  );
}
