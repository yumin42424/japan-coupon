import Link from "next/link";
import { Home, Ticket, User, Shield, LogIn, Trophy } from "lucide-react";
import { auth } from "@/auth";
import { getIsAdmin } from "@/lib/admin";
import { ScrollHeader } from "@/components/scroll-header";
import { NavLink } from "@/components/nav-link";
import { MobileMenu } from "@/components/mobile-menu";
import { LanguageSwitcher } from "@/components/language-switcher";
import { getT } from "@/i18n/server";

// 헤더 메뉴 — 글자만. 지금 있는 페이지는 먹색 글자 + 헤더 아래 선에 붙는 홍색 밑줄로 표시한다.
const MENU_ITEM =
  "relative flex h-full shrink-0 items-center whitespace-nowrap px-3 text-[0.8125rem] tracking-[0.04em] transition-colors";
const MENU_ACTIVE =
  "font-bold text-foreground after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:bg-primary";
const MENU_INACTIVE = "font-medium text-foreground/65 hover:text-foreground";

export async function Nav() {
  const t = await getT();
  const session = await auth();
  const isAdmin = await getIsAdmin();

  return (
    <>
      <ScrollHeader>
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 md:h-16">
          <Link href="/" className="font-display shrink-0 text-[1.1875rem] font-bold leading-none tracking-tight text-foreground">
            K-Coupon <span className="text-primary">Japan</span>
          </Link>

          {/* 데스크탑 중앙 내비 — 로고/우측 액션 사이에 남는 공간을 채워서 오른쪽으로 쏠리지 않게 가운데 정렬 */}
          <nav aria-label={t("メインメニュー")} className="hidden h-full flex-1 items-center justify-center md:flex">
            <NavLink href="/coupons" className={MENU_ITEM} activeClassName={MENU_ACTIVE} inactiveClassName={MENU_INACTIVE}>
              {t("クーポン")}
            </NavLink>
            <NavLink href="/nearby" className={`hidden xl:flex ${MENU_ITEM}`} activeClassName={MENU_ACTIVE} inactiveClassName={MENU_INACTIVE}>
              {t("現在地から")}
            </NavLink>
            <NavLink href="/ranking" className={`hidden xl:flex ${MENU_ITEM}`} activeClassName={MENU_ACTIVE} inactiveClassName={MENU_INACTIVE}>
              {t("おすすめ")}
            </NavLink>
            <NavLink href="/guide" className={`hidden xl:flex ${MENU_ITEM}`} activeClassName={MENU_ACTIVE} inactiveClassName={MENU_INACTIVE}>
              {t("初めての方へ")}
            </NavLink>
            <NavLink href="/notices" className={`hidden xl:flex ${MENU_ITEM}`} activeClassName={MENU_ACTIVE} inactiveClassName={MENU_INACTIVE}>
              {t("お知らせ")}
            </NavLink>
            <NavLink href="/board" className={MENU_ITEM} activeClassName={MENU_ACTIVE} inactiveClassName={MENU_INACTIVE}>
              {t("コミュニティ")}
            </NavLink>
            {/* 태블릿 폭: 위에서 숨긴 메뉴(現在地・おすすめ・初めての方へ・お知らせ)와 안내 페이지로 가는 길 */}
            <div className="flex h-full items-center xl:hidden">
              <MobileMenu variant="header" />
            </div>
          </nav>

          {/* 데스크탑 우측 액션 (로그인/가입 또는 마이페이지/유저) — 항상 오른쪽 끝에 고정 */}
          <div className="hidden h-full shrink-0 items-center md:flex">
            <LanguageSwitcher />
            {session?.user ? (
              <>
                <NavLink href="/mypage" className={MENU_ITEM} activeClassName={MENU_ACTIVE} inactiveClassName={MENU_INACTIVE}>
                  {t("マイページ")}
                </NavLink>
                {isAdmin && (
                  <NavLink href="/admin" className={`gap-1.5 ${MENU_ITEM}`} activeClassName={MENU_ACTIVE} inactiveClassName={MENU_INACTIVE}>
                    <Shield className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                    <span className="hidden lg:inline">{t("管理者")}</span>
                    <span className="sr-only lg:hidden">{t("管理者")}</span>
                  </NavLink>
                )}
                <span className="ml-2 hidden max-w-[9rem] truncate border-l border-border pl-4 text-caption text-muted lg:block">
                  {session.user.name}
                </span>
              </>
            ) : (
              <>
                <NavLink href="/login" className={MENU_ITEM} activeClassName={MENU_ACTIVE} inactiveClassName={MENU_INACTIVE}>
                  {t("ログイン")}
                </NavLink>
                <Link href="/signup" className="btn btn-ink btn-sm ml-2 shrink-0 whitespace-nowrap">
                  {t("無料会員登録")}
                </Link>
              </>
            )}
          </div>

          {/* 모바일: 로그인 상태만 압축해서 표시, 나머지는 하단 탭바가 담당 */}
          <div className="ml-auto flex items-center gap-1.5 md:hidden">
            <LanguageSwitcher />
            {session?.user ? (
              <span className="max-w-[7rem] truncate text-caption text-muted">{session.user.name}</span>
            ) : (
              <Link href="/signup" className="btn btn-ink btn-sm whitespace-nowrap">
                {t("無料登録")}
              </Link>
            )}
          </div>
        </div>
      </ScrollHeader>

      {/* 모바일 전용 하단 탭바 — 높이를 --bottom-nav-h 하나로 고정해서
          body의 여백/쿠폰상세 sticky CTA와 항상 같은 기준으로 맞물리게 한다.
          (배경 블러는 쓰지 않는다 — 블러가 있으면 안에서 여는 메뉴 패널의 고정 위치 기준이 탭바로 바뀐다) */}
      <nav
        aria-label={t("タブメニュー")}
        className="fixed inset-x-0 bottom-0 z-10 flex items-stretch border-t border-foreground bg-background md:hidden"
        style={{ height: "var(--bottom-nav-h)", paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="mx-auto flex w-full max-w-3xl items-stretch justify-around px-1">
          <TabItem href="/" icon={Home} label={t("ホーム")} />
          <TabItem href="/coupons" icon={Ticket} label={t("クーポン")} />
          <TabItem href="/ranking" icon={Trophy} label={t("おすすめ")} />
          {session?.user ? (
            <TabItem href="/mypage" icon={User} label={t("マイページ")} />
          ) : (
            <TabItem href="/login" icon={LogIn} label={t("ログイン")} />
          )}
          {isAdmin && <TabItem href="/admin" icon={Shield} label={t("管理者")} />}
          <MobileMenu variant="tab" />
        </div>
      </nav>
    </>
  );
}

function TabItem({
  href,
  icon: Icon,
  label,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  label: string;
}) {
  return (
    <NavLink
      href={href}
      className="relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-0.5 text-xs transition-colors"
      // 지금 탭: 먹색 굵은 글자 + 탭바 윗선에 붙는 홍색 막대
      activeClassName="font-bold text-foreground before:absolute before:inset-x-3 before:-top-px before:h-0.5 before:bg-primary"
      inactiveClassName="font-medium text-foreground/55"
    >
      <Icon className="h-5 w-5" strokeWidth={1.9} />
      <span className="tab-label max-w-full truncate">{label}</span>
    </NavLink>
  );
}
