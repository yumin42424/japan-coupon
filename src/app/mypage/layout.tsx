import type { Metadata } from "next";
import { getT } from "@/i18n/server";

// 로그인·계정·개인 화면은 검색엔진에 노출하지 않는다 (접근 제어는 별도로 서버에서 수행하며, noindex는 노출 방지용).
export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  // 하위 화면(ポイント·アカウント設定)이 자기 제목을 따로 정하므로, 여기서 template 을 다시 넘겨 준다.
  // 문자열로만 두면 최상위 layout 의 "%s | K-Coupon Japan" 이 하위 화면까지 내려가지 않는다.
  return {
    title: { default: t("マイページ"), template: "%s | K-Coupon Japan" },
    robots: { index: false, follow: false },
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
