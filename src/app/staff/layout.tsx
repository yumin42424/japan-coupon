import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { StaffHeader, StaffTabs } from "./staff-nav";

// 매장 직원 전용 화면 — 검색 결과에 나오지 않게 한다. 접근 권한 확인은 각 page 가 데이터를 읽기 전에 한다.
// 공개 사이트 헤더·하단 탭은 숨기고(PublicChrome), 매장용 상단 바·하단 탭(QR処理 · 売上 · 店舗情報)을 쓴다.
// 하단 탭 높이는 공개 사이트와 같은 --bottom-nav-h 라서 body 아래 여백과 맞는다.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("店舗用"), robots: { index: false, follow: false } };
}

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <StaffHeader />
      {children}
      <StaffTabs />
    </>
  );
}
