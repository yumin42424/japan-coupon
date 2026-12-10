"use server";

import bcrypt from "bcryptjs";
import { auth, signOut } from "@/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { forgetTranslations } from "@/i18n/content";
import { isRateLimited } from "@/lib/rate-limit";

export type SettingsState = { error?: string; success?: string };

export async function updateNickname(
  _prevState: SettingsState,
  formData: FormData
): Promise<SettingsState> {
  const session = await auth();
  if (!session?.user?.id) return { error: "ログインが必要です。" };

  const nickname = (formData.get("nickname") as string)?.trim();
  if (!nickname) {
    return { error: "ニックネームを入力してください。" };
  }
  if (nickname.length > 30) {
    return { error: "ニックネームは30文字以内で入力してください。" };
  }

  const { error } = await supabaseAdmin
    .from("users")
    .update({ nickname })
    .eq("id", session.user.id);

  if (error) {
    return { error: "更新に失敗しました。" };
  }

  return { success: "ニックネームを変更しました。" };
}

export async function changePassword(
  _prevState: SettingsState,
  formData: FormData
): Promise<SettingsState> {
  const session = await auth();
  if (!session?.user?.id) return { error: "ログインが必要です。" };

  const currentPassword = formData.get("currentPassword") as string;
  const newPassword = formData.get("newPassword") as string;

  if (!currentPassword || !newPassword) {
    return { error: "すべての項目を入力してください。" };
  }
  if (newPassword.length < 8) {
    return { error: "新しいパスワードは8文字以上で入力してください。" };
  }
  if (newPassword.length > 128) {
    return { error: "新しいパスワードは128文字以内で入力してください。" };
  }

  const { data: user } = await supabaseAdmin
    .from("users")
    .select("password_hash")
    .eq("id", session.user.id)
    .maybeSingle();

  if (!user?.password_hash) {
    return {
      error: "この方法ではパスワードを設定できません。",
    };
  }

  // 현재 비밀번호를 계속 넣어 보며 맞히는 시도를 막는다(1시간에 10번까지, 넘으면 1시간 잠금).
  if (await isRateLimited(`pwchange:user:${session.user.id}`, { max: 10, windowMs: 60 * 60 * 1000, lockMs: 60 * 60 * 1000 })) {
    return { error: "リクエストが多すぎます。しばらくしてからもう一度お試しください。" };
  }

  const isValid = await bcrypt.compare(currentPassword, user.password_hash);
  if (!isValid) {
    return { error: "現在のパスワードが正しくありません。" };
  }

  const newHash = await bcrypt.hash(newPassword, 10);
  const { error } = await supabaseAdmin
    .from("users")
    .update({ password_hash: newHash })
    .eq("id", session.user.id);

  if (error) {
    return { error: "更新に失敗しました。" };
  }

  return { success: "パスワードを変更しました。" };
}

export async function deleteAccount(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- useActionState always passes prevState
  _prevState: SettingsState
): Promise<SettingsState> {
  const session = await auth();
  if (!session?.user?.id) return { error: "ログインが必要です。" };
  const userId = session.user.id;

  // 개인정보처리방침 제3조: 탈퇴 시 지체 없이 파기. FK 제약 때문에
  // 사용자를 참조하는 행들을 먼저 지우고 마지막에 users 행을 지운다.
  const { data: userRow } = await supabaseAdmin.from("users").select("email").eq("id", userId).maybeSingle();

  // 리뷰에 올린 사진은 공개 버킷에 `${userId}/...` 경로로 저장돼 있다 — 탈퇴하면 사진 파일도 함께 지운다.
  const { data: photoFiles } = await supabaseAdmin.storage.from("review-photos").list(userId, { limit: 1000 });
  if (photoFiles && photoFiles.length > 0) {
    await supabaseAdmin.storage.from("review-photos").remove(photoFiles.map((f) => `${userId}/${f.name}`));
  }

  // 이메일 인증/비밀번호 재설정 토큰(auth_tokens)은 users를 참조(FK)하므로 먼저 지우지 않으면 users 삭제가 막힐 수 있다.
  await supabaseAdmin.from("auth_tokens").delete().eq("user_id", userId);
  if (userRow?.email) {
    // 이메일의 "_"·"%"는 LIKE에서 와일드카드라서, 비슷한 다른 주소의 기록까지 지우지 않게 이스케이프한다.
    const likeSafeEmail = userRow.email.replace(/[\\%_]/g, "\\$&");
    await supabaseAdmin.from("login_attempts").delete().like("email", `%|${likeSafeEmail}`);
    await supabaseAdmin.from("login_attempts").delete().eq("email", userRow.email);
    // 비밀번호 재설정 요청 횟수 기록(lib/rate-limit.ts, 키에 이메일 주소가 들어감)도 함께 지운다.
    await supabaseAdmin.from("signup_attempts").delete().eq("ip", `reset:email:${userRow.email}`);
  }
  // 회원 ID로 남는 횟수 기록(게시글 작성·확인 메일 재발송)
  await supabaseAdmin.from("signup_attempts").delete().in("ip", [`post:user:${userId}`, `verify-resend:${userId}`]);
  await supabaseAdmin.from("coupon_events").delete().eq("user_id", userId);
  await supabaseAdmin.from("point_events").delete().eq("user_id", userId);
  await supabaseAdmin.from("user_interest_categories").delete().eq("user_id", userId);
  await supabaseAdmin.from("user_interest_areas").delete().eq("user_id", userId);
  const [{ data: ownPosts }, { data: ownReviews }, { data: ownComments }] = await Promise.all([
    supabaseAdmin.from("posts").select("title, body").eq("user_id", userId),
    supabaseAdmin.from("reviews").select("body").eq("user_id", userId),
    // 게시판 댓글(20261206 마이그레이션 전이면 테이블이 없어 빈 결과)
    supabaseAdmin.from("post_comments").select("body").eq("user_id", userId),
  ]);
  await forgetTranslations([
    ...(ownPosts ?? []).flatMap((post) => [post.title, post.body]),
    ...(ownReviews ?? []).map((review) => review.body),
    ...((ownComments ?? []) as { body: string }[]).map((comment) => comment.body),
  ]);
  // 회원이 지워지면 DB가 함께 지우지만(FK), 순서와 상관없이 확실히 남지 않게 먼저 지운다. 테이블이 없으면 아무 일도 없다.
  await supabaseAdmin.from("post_comments").delete().eq("user_id", userId);
  await supabaseAdmin.from("post_votes").delete().eq("user_id", userId);
  await supabaseAdmin.from("posts").delete().eq("user_id", userId);
  await supabaseAdmin.from("reviews").delete().eq("user_id", userId);
  const { error } = await supabaseAdmin.from("users").delete().eq("id", userId);

  if (error) {
    return {
      error: "退会処理に失敗しました。しばらくしてからもう一度お試しください。",
    };
  }

  await signOut({ redirectTo: "/" });
  return {};
}
