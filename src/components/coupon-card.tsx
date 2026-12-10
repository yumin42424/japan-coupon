"use client";

import Image from "next/image";
import Link from "next/link";
import { LocateFixed, Star } from "lucide-react";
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
 *
 * 구성: 사진(3:2, 왼쪽 위에 할인율 깃발) → 분류 줄 → 혜택(가장 크게) → 매장명 → 꼬리표(마감·수량·회원 한정).
 * 테두리 한 줄로 구분하고 그림자는 쓰지 않는다. 올리면 테두리가 먹색으로 바뀐다.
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
  const soldOut = stock?.remaining === 0;
  const hasTags = (urgent && daysLeft != null) || !!stock || memberOnly || popularWithJapanese;

  return (
    <Link
      href={href}
      className={`group flex h-full flex-col border border-border bg-card transition-colors duration-150 hover:border-foreground ${className ?? ""}`}
    >
      <div className="relative aspect-[3/2] w-full overflow-hidden bg-background-alt">
        {image && (
          <Image
            src={image}
            alt=""
            fill
            sizes="(min-width: 1024px) 280px, (min-width: 640px) 31vw, 46vw"
            className={`object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:group-hover:scale-100 ${
              soldOut ? "grayscale" : ""
            }`}
          />
        )}
        {/* 카테고리 사진(그 매장의 실제 사진이 아님)이라는 표시 */}
        {image && (
          <>
            <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/45 to-transparent" />
            <span className="absolute bottom-1.5 right-2 text-[0.625rem] leading-none text-white/90">{t("写真はイメージです")}</span>
          </>
        )}
        {discountRate != null && (
          <span className="num absolute left-0 top-0 bg-primary px-2 py-1.5 text-[0.9375rem] leading-none text-white">
            -{discountRate}%
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col px-3.5 pb-3.5 pt-3">
        <p className="flex items-center gap-2 text-label text-muted">
          <span className="min-w-0 truncate">
            {t(categoryInfo?.ja)}
            {areaInfo && ` / ${t(areaInfo.ja)}`}
          </span>
          {rating && (
            <span className="flex shrink-0 items-center gap-0.5 font-bold text-foreground">
              <Star className="h-3 w-3 text-primary" fill="currentColor" strokeWidth={0} aria-hidden="true" />
              {rating.avg.toFixed(1)}
            </span>
          )}
          {distance && (
            <span className="ml-auto flex shrink-0 items-center gap-0.5 font-bold text-foreground">
              <LocateFixed className="h-3 w-3" aria-hidden="true" />
              {distance}
            </span>
          )}
        </p>
        <p className="mt-1.5 line-clamp-2 text-[1rem] font-bold leading-snug text-foreground">{benefit}</p>
        <p className="mt-1 truncate text-caption text-muted">{storeName}</p>

        {hasTags && (
          <p className="mt-auto flex flex-wrap gap-1 pt-3">
            {urgent && daysLeft != null && (
              <span className="tag tag-wrap tag-solid">{daysLeft <= 0 ? t("本日締切") : t("あと{daysLeft}日", { daysLeft })}</span>
            )}
            {stock && (
              <span className={`tag tag-wrap ${soldOut ? "text-muted" : "text-primary"}`}>
                {soldOut ? t("配布終了") : t("残り{remaining}枚", { remaining: stock.remaining })}
              </span>
            )}
            {memberOnly && <span className="tag tag-wrap text-foreground">{t("会員限定")}</span>}
            {popularWithJapanese && <span className="tag tag-wrap text-foreground">{t("日本人に人気")}</span>}
          </p>
        )}
      </div>
    </Link>
  );
}
