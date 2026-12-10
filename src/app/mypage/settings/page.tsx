import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { NicknameForm, PasswordForm, DeleteAccountSection } from "./settings-forms";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("アカウント設定") };
}

export default async function MyPageSettingsPage() {
  const t = await getT();
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }

  const { data: user } = await supabaseAdmin
    .from("users")
    .select("nickname, password_hash")
    .eq("id", session.user.id)
    .maybeSingle();

  if (!user) redirect("/login");

  return (
    <main className="mx-auto max-w-md px-5 py-9 sm:px-6 lg:py-14">
      <p className="eyebrow mb-1.5 text-primary">Settings</p>
      <h1 className="text-h1">
        {t("アカウント設定")}
      </h1>

      <div className="mt-6 flex flex-col gap-6">
        <NicknameForm currentNickname={user.nickname} />
        <PasswordForm hasPassword={!!user.password_hash} />
        <DeleteAccountSection />
      </div>
    </main>
  );
}
