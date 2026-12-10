"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useT } from "@/i18n/client";

// 홈 히어로(PC)의 지역 사진. 사진 위에 글자를 올리지 않고, 사진 아래 줄에 지역명·순번·넘김 버튼을 둔다.
export function HeroImageCarousel({
  images,
}: {
  images: { src: string; label: string; sub?: string | null }[];
}) {
  const t = useT();
  const [index, setIndex] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (images.length <= 1) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    timerRef.current = setInterval(() => {
      setIndex((i) => (i + 1) % images.length);
    }, 5000);
  }, [images.length]);

  useEffect(() => {
    startTimer();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [startTimer]);

  // 수동으로 넘겼을 때는 자동 전환 타이머를 그 시점부터 다시 재시작한다 —
  // 그래야 클릭 직후 곧바로 또 넘어가는 어색한 타이밍이 안 생긴다.
  // setIndex는 항상 함수형 업데이트로 호출한다 — 화살표를 빠르게 연속 클릭하면
  // 리렌더 전에 onClick이 겹쳐 실행될 수 있는데, 그때 바깥의 index를 직접 읽으면
  // 두 번째 클릭이 오래된 값을 보고 계산해서 제자리로 돌아가버린다.
  const shiftTo = (updater: (i: number) => number) => {
    setIndex((i) => ((updater(i) % images.length) + images.length) % images.length);
    startTimer();
  };
  const prev = () => shiftTo((i) => i - 1);
  const next = () => shiftTo((i) => i + 1);

  const current = images[index];
  const arrow =
    "flex h-9 w-9 items-center justify-center border border-border text-foreground transition-colors hover:border-foreground";

  return (
    <div className="flex h-full w-full flex-col">
      <div className="relative min-h-0 flex-1 overflow-hidden bg-background-alt">
        {images.map((image, i) => (
          <Image
            key={image.src}
            src={image.src}
            alt=""
            fill
            sizes="(min-width: 1024px) 40vw, 100vw"
            priority={i === 0}
            className={`object-cover transition-opacity duration-1000 ease-in-out motion-reduce:transition-none ${
              i === index ? "opacity-100" : "opacity-0"
            }`}
          />
        ))}
      </div>

      <div className="flex items-center justify-between gap-3 border-b border-foreground py-2.5">
        <p className="flex min-w-0 items-baseline gap-3" aria-live="polite">
          <span className="font-display truncate text-[1.0625rem] font-bold">{current?.label}</span>
          {current?.sub && <span className="eyebrow shrink-0 text-muted">{current.sub}</span>}
        </p>
        {images.length > 1 && (
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="num mr-1.5 text-caption text-muted">
              {index + 1} / {images.length}
            </span>
            <button type="button" onClick={prev} aria-label={t("前の写真")} className={arrow}>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button type="button" onClick={next} aria-label={t("次の写真")} className={arrow}>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
