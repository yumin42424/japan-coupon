"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { QrCode, BarChart3, Store } from "lucide-react";
import { useT } from "@/i18n/client";

// 매장용 화면의 상단 바와 하단 탭. 휴대폰에서 한 손으로 쓰기 쉽게 탭을 아래에 둔다(PC에서도 같은 구성).
// 초대 링크 화면(/staff/join)은 아직 직원이 아닐 수 있으므로 탭을 숨긴다.
const TABS = [
  { href: "/staff/redeem", ja: "QR処理", icon: QrCode },
  { href: "/staff/sales", ja: "売上", icon: BarChart3 },
  { href: "/staff/store", ja: "店舗情報", icon: Store },
] as const;

export function StaffHeader() {
  const t = useT();
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background">
      <div className="mx-auto flex h-14 max-w-md items-center justify-between px-5">
        <Link href="/staff/redeem" className="font-display text-[1.0625rem] font-bold leading-none tracking-tight">
          K-Coupon <span className="text-primary">{t("店舗用")}</span>
        </Link>
        <Link href="/" className="text-caption text-muted underline underline-offset-4">
          {t("サイトを見る")}
        </Link>
      </div>
    </header>
  );
}

export function StaffTabs() {
  const t = useT();
  const pathname = usePathname();
  if (pathname?.startsWith("/staff/join")) return null;
  return (
    <nav
      aria-label={t("店舗用メニュー")}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-foreground bg-background"
      style={{ height: "var(--bottom-nav-h)", paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto grid h-full max-w-md grid-cols-3">
        {TABS.map(({ href, ja, icon: Icon }) => {
          const active = pathname === href;
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`relative flex h-full flex-col items-center justify-center gap-0.5 text-label ${
                  active
                    ? "font-bold text-foreground before:absolute before:inset-x-6 before:-top-px before:h-0.5 before:bg-primary"
                    : "font-medium text-foreground/55 hover:text-foreground"
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
                {t(ja)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
