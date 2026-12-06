import Link from "next/link";
import { AlertCircle, CheckCircle2, Store } from "lucide-react";
import { auth } from "@/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { checkInvite } from "@/lib/store-import-server";
import { getStaffStoreIds } from "@/lib/staff";
import { getT } from "@/i18n/server";
import { JoinForm } from "./join-form";

// 매장 직원 초대 링크로 들어오는 화면. 링크를 여는 것만으로는 아무것도 바뀌지 않고(미리보기·크롤러 대비),
// 로그인한 본인이 「参加する」를 눌러야 연결된다.
export default async function StaffJoinPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const t = await getT();
  const { token = "" } = await searchParams;
  const check = checkInvite(token);
  const store = check.ok
    ? (await supabaseAdmin.from("stores").select("id, name").eq("id", check.storeId).maybeSingle()).data
    : null;

  const shell = (children: React.ReactNode) => (
    <main className="mx-auto max-w-md px-6 py-10">
      <h1 className="flex items-center gap-2 text-h1 font-display tracking-tight">
        <Store className="h-6 w-6 text-primary" aria-hidden="true" />
        {t("店舗スタッフ登録")}
      </h1>
      {children}
    </main>
  );

  if (!check.ok || !store) {
    return shell(
      <p className="mt-6 flex items-start gap-1.5 rounded-xl border border-border bg-card p-4 text-body text-primary" role="alert">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        {!check.ok && check.reason === "expired"
          ? t("招待リンクの有効期限が切れています。運営に新しいリンクを依頼してください。")
          : t("この招待リンクは無効です。")}
      </p>
    );
  }

  const session = await auth();
  const userId = session?.user?.id;
  const callback = encodeURIComponent(`/staff/join?token=${token}`);

  if (!userId) {
    return shell(
      <div className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-card">
        <p className="text-body">{t("「{store}」のスタッフとして参加するには、ログインまたは会員登録をしてください。", { store: store.name })}</p>
        <p className="mt-1 text-caption text-muted">{t("登録後、このページに戻ってきます。会員登録は無料です。")}</p>
        <div className="mt-4 flex flex-col gap-2">
          <Link href={`/signup?callbackUrl=${callback}`} className="btn-glossy rounded-lg px-4 py-3 text-center text-body font-bold text-primary-foreground">
            {t("無料会員登録")}
          </Link>
          <Link href={`/login?callbackUrl=${callback}`} className="rounded-lg border border-border px-4 py-3 text-center text-body font-bold">
            {t("ログイン")}
          </Link>
        </div>
      </div>
    );
  }

  const already = (await getStaffStoreIds(userId)).includes(store.id);
  return shell(
    <div className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-card">
      {already ? (
        <>
          <p className="flex items-center gap-1.5 text-body text-success">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            {t("すでに「{store}」のスタッフとして登録されています。", { store: store.name })}
          </p>
          <Link href="/staff/redeem" className="btn-glossy mt-4 block rounded-lg px-4 py-3 text-center text-body font-bold text-primary-foreground">
            {t("店舗用画面を開く")}
          </Link>
        </>
      ) : (
        <>
          <p className="text-body">{t("「{store}」のスタッフとして参加します。参加すると、この店舗のクーポンのQR処理と売上の確認ができます。", { store: store.name })}</p>
          <JoinForm token={token} />
        </>
      )}
    </div>
  );
}
