import type { Metadata } from "next";
import { auth, signOut } from "@/auth";
import { requireAdminPage } from "@/lib/admin";
import { AdminNav } from "./admin-nav";

export const metadata: Metadata = {
  title: "관리자",
  robots: { index: false, follow: false },
};

// 관리자 화면은 한국어다. 사이트 언어가 일본어(기본값)여도 한글이 일본어 글꼴의 대체 글꼴로 그려지지 않도록,
// 이 영역 안에서만 본문·제목 글꼴을 한국어 고딕으로 바꾼다(제목도 고딕 — 표와 숫자가 많은 화면이라 명조를 쓰지 않는다).
const KO_FONT = '"Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", system-ui, -apple-system, "Segoe UI", sans-serif';
const adminFonts = { "--font-body": KO_FONT, "--font-heading": KO_FONT } as React.CSSProperties;

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAdminPage();
  const session = await auth();
  const userName = session?.user?.name || session?.user?.email || "";

  // 마이페이지의 로그아웃과 같은 방식(next-auth 의 signOut). 자기 세션만 끝내는 동작이라 관리자 확인은 따로 두지 않는다.
  const logout = (
    <form
      action={async () => {
        "use server";
        await signOut({ redirectTo: "/" });
      }}
    >
      <button type="submit" className="text-caption text-muted underline underline-offset-4 hover:text-foreground">
        로그아웃
      </button>
    </form>
  );

  return (
    <div lang="ko" style={adminFonts} className="w-full break-keep font-sans text-foreground [overflow-wrap:anywhere] lg:flex lg:items-start">
      <AdminNav userName={userName} logout={logout} />
      <div className="min-w-0 lg:flex-1">
        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
