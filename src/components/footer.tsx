import Link from "next/link";
import { getT } from "@/i18n/server";

const MENU_LINKS = [
  { href: "/coupons", ja: "クーポンを探す" },
  { href: "/nearby", ja: "現在地から探す" },
  { href: "/ranking", ja: "おすすめランキング" },
  { href: "/guide", ja: "初めての方へ" },
  { href: "/notices", ja: "お知らせ" },
  { href: "/board", ja: "コミュニティ" },
];

const ABOUT_LINKS = [
  { href: "/about", ja: "K-Coupon Japanについて" },
  { href: "/partnership", ja: "店舗の方へ" },
  { href: "/support", ja: "お問い合わせ" },
];

const LEGAL_LINKS = [
  { href: "/terms", ja: "利用規約" },
  { href: "/privacy", ja: "プライバシーポリシー" },
  { href: "/credits", ja: "画像クレジット" },
];

// 먹색 띠. 사이트 이름을 크게 두고, 메뉴는 세 묶음의 선 목록으로 둔다.
export async function Footer() {
  const t = await getT();
  const groups = [
    { label: "Menu", aria: t("フッターメニュー"), links: MENU_LINKS },
    { label: "About", aria: t("サービス情報"), links: ABOUT_LINKS },
    { label: "Legal", aria: t("規約・ポリシー"), links: LEGAL_LINKS },
  ];
  return (
    <footer className="mt-auto bg-ink px-5 pb-10 pt-14 text-on-ink sm:px-6 lg:pt-20">
      <div className="mx-auto max-w-6xl">
        <div className="lg:grid lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-5">
            <p className="font-display text-[1.75rem] font-bold leading-none tracking-tight lg:text-[2.25rem]">
              K-Coupon <span className="text-[#ef6a73]">Japan</span>
            </p>
            <p className="mt-4 max-w-xs text-body text-on-ink-muted">{t("日本人旅行者向けの韓国クーポンサイト")}</p>
          </div>

          <div className="mt-10 grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:col-span-7 lg:mt-0">
            {groups.map((group) => (
              <nav key={group.label} aria-label={group.aria}>
                <p className="eyebrow border-b border-on-ink/25 pb-2.5 text-on-ink-muted">{group.label}</p>
                <ul className="mt-1.5">
                  {group.links.map((l) => (
                    <li key={l.ja}>
                      <Link
                        href={l.href}
                        className="block py-2 text-body text-on-ink/85 underline-offset-4 transition-colors hover:text-on-ink hover:underline"
                      >
                        {t(l.ja)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>

        <p className="mt-14 border-t border-on-ink/25 pt-5 text-caption text-on-ink-muted">
          © {new Date().getFullYear()} K-Coupon Japan
        </p>
      </div>
    </footer>
  );
}
