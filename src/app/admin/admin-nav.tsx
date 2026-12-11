"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/admin", label: "대시보드" },
  { href: "/admin/coupons", label: "쿠폰" },
  { href: "/admin/stores", label: "매장" },
  { href: "/admin/stores/import", label: "매장 일괄 등록" },
  { href: "/admin/staff", label: "직원" },
  { href: "/admin/members", label: "회원" },
  { href: "/admin/notices", label: "공지" },
  { href: "/admin/landing-pages", label: "랜딩 페이지" },
  { href: "/admin/reports", label: "신고" },
  { href: "/admin/redeem", label: "사용 처리" },
] as const;

// 지금 주소에 해당하는 메뉴. /admin/stores/import 처럼 겹치는 주소는 더 긴 쪽(매장 일괄 등록)을 고른다.
function activeHref(pathname: string | null): string {
  if (!pathname) return "";
  let best = "";
  for (const { href } of ITEMS) {
    const match = href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
    if (match && href.length > best.length) best = href;
  }
  return best;
}

// 관리자 공통 메뉴. 넓은 화면(lg 이상)에서는 사이트 머리글 바로 아래에 붙어 따라오는 왼쪽 세로 메뉴(머리글·바닥글을 가리지 않는다),
// 좁은 화면에서는 위쪽 막대와 옆으로 미는 메뉴 줄.
// 선택된 메뉴는 먹색 굵은 글씨와 홍색 막대로만 표시한다.
export function AdminNav({ userName, logout }: { userName: string; logout: React.ReactNode }) {
  const current = activeHref(usePathname());

  return (
    <>
      <aside className="hidden border-r border-border bg-background-alt lg:sticky lg:top-[calc(4rem+1px)] lg:flex lg:h-[calc(100dvh-4rem-1px)] lg:w-56 lg:shrink-0 lg:flex-col">
        <div className="border-b border-border px-5 py-5">
          <Link href="/admin" className="block text-body font-bold tracking-tight">
            K-Coupon Japan
          </Link>
          <p className="mt-0.5 text-label text-muted">관리자</p>
        </div>
        <nav aria-label="관리자 메뉴" className="flex-1 overflow-y-auto py-3">
          <ul>
            {ITEMS.map(({ href, label }) => {
              const active = href === current;
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`block border-l-[3px] py-2 pl-[1.0625rem] pr-5 text-body ${
                      active
                        ? "border-primary font-bold text-foreground"
                        : "border-transparent text-muted hover:text-foreground"
                    }`}
                  >
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="border-t border-border px-5 py-4 text-caption">
          <Link href="/" className="underline underline-offset-4 hover:text-primary">
            사이트 보기
          </Link>
          {userName && (
            <p className="mt-3 truncate text-muted" title={userName}>
              {userName}
            </p>
          )}
          <div className="mt-1">{logout}</div>
        </div>
      </aside>

      <header className="sticky top-0 z-20 border-b border-border bg-background lg:hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <Link href="/admin" className="min-w-0 truncate text-body font-bold tracking-tight">
            K-Coupon Japan <span className="text-label font-normal text-muted">관리자</span>
          </Link>
          <div className="flex shrink-0 items-center gap-3 text-caption">
            <Link href="/" className="underline underline-offset-4">
              사이트 보기
            </Link>
            {logout}
          </div>
        </div>
        <nav aria-label="관리자 메뉴" className="overflow-x-auto border-t border-border">
          <ul className="flex w-max px-2">
            {ITEMS.map(({ href, label }) => {
              const active = href === current;
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`block whitespace-nowrap border-b-[3px] px-3 pb-2 pt-2.5 text-caption ${
                      active ? "border-primary font-bold text-foreground" : "border-transparent text-muted"
                    }`}
                  >
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </header>
    </>
  );
}
