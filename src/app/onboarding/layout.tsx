import type { Metadata } from "next";
import { getT } from "@/i18n/server";

// 로그인·계정·개인 화면은 검색엔진에 노출하지 않는다 (접근 제어는 별도로 서버에서 수행하며, noindex는 노출 방지용).
export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("興味・エリアを選択"), robots: { index: false, follow: false } };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
