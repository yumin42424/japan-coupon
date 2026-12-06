"use server";

import * as Sentry from "@sentry/nextjs";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { checkInvite } from "@/lib/store-import-server";

const MAX_STAFF_PER_STORE = 10;
export type JoinState = { error?: string };

// 초대 링크로 매장 직원이 된다. 토큰(서명·만료)과 로그인 세션은 서버에서만 확인하고, 폼 값은 토큰 하나만 받는다.
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- useActionState always passes prevState
export async function joinStore(token: string, _prev: JoinState): Promise<JoinState> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect(`/login?callbackUrl=${encodeURIComponent(`/staff/join?token=${token}`)}`);

  const check = checkInvite(token);
  if (!check.ok) return { error: check.reason === "expired" ? "招待リンクの有効期限が切れています。運営に新しいリンクを依頼してください。" : "この招待リンクは無効です。" };

  const { data: store } = await supabaseAdmin.from("stores").select("id").eq("id", check.storeId).maybeSingle();
  if (!store) return { error: "この招待リンクは無効です。" };

  const { count } = await supabaseAdmin.from("store_staff").select("user_id", { count: "exact", head: true }).eq("store_id", store.id);
  if ((count ?? 0) >= MAX_STAFF_PER_STORE) return { error: "この店舗のスタッフ数が上限に達しています。運営にお問い合わせください。" };

  const { error } = await supabaseAdmin.from("store_staff").insert({ user_id: userId, store_id: store.id, created_by: null });
  if (error && error.code !== "23505") {
    Sentry.captureException(new Error(`staff join failed (${error.code ?? "no-code"})`));
    return { error: "登録に失敗しました。しばらくしてからもう一度お試しください。" };
  }
  redirect("/staff/redeem?joined=1");
}
