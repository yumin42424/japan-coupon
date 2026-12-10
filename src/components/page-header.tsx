import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";

// 공개 페이지의 머리 — 돌아가기 링크(선택) · 라틴 꼬리표(선택) · 명조 제목 · 설명, 아래에 선 하나.
// 모든 목록·안내 페이지가 같은 머리를 써서 페이지마다 제목 모양이 달라지지 않게 한다.
export function PageHeader({
  title,
  eyebrow,
  lead,
  back,
  width = "wide",
  children,
}: {
  title: ReactNode;
  /** 제목 위의 라틴 꼬리표("Coupons" 등). 번역하지 않는 표기 */
  eyebrow?: string;
  lead?: ReactNode;
  back?: { href: string; label: string };
  /** wide: 목록(6xl) / text: 글 위주 페이지(3xl) */
  width?: "wide" | "text";
  children?: ReactNode;
}) {
  return (
    <header className="border-b border-border">
      <div className={`mx-auto px-5 pb-6 pt-7 sm:px-6 lg:pb-9 lg:pt-12 ${width === "wide" ? "max-w-6xl" : "max-w-3xl"}`}>
        {back && (
          <Link
            href={back.href}
            className="-ml-1 mb-3 inline-flex items-center gap-0.5 py-1 text-caption text-muted transition-colors hover:text-foreground"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            {back.label}
          </Link>
        )}
        {eyebrow && <p className="eyebrow mb-1.5 text-primary">{eyebrow}</p>}
        <h1 className="text-h1">{title}</h1>
        {lead && <p className="mt-2.5 max-w-2xl text-body text-muted">{lead}</p>}
        {children}
      </div>
    </header>
  );
}
