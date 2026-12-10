import Link from "next/link";
import type { LucideIcon } from "lucide-react";

// 목록이 비었을 때의 안내 — 점선 상자 대신 위아래 선 사이에 문장과 링크만 둔다.
// icon 은 예전 호출부와의 호환을 위해 받지만 그리지 않는다(문장만으로 충분하다).
export function EmptyState({
  message,
  ctaLabel,
  ctaHref,
}: {
  icon?: LucideIcon;
  message: string;
  ctaLabel?: string;
  ctaHref?: string;
}) {
  return (
    <div className="border-y border-border px-2 py-12 text-center sm:py-16">
      <p className="mx-auto max-w-md text-body text-foreground/80">{message}</p>
      {ctaLabel && ctaHref && (
        <Link href={ctaHref} className="btn btn-outline btn-sm mt-5">
          {ctaLabel}
        </Link>
      )}
    </div>
  );
}
