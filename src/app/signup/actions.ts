"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { signIn } from "@/auth";
import { SIGNUPS_ENABLED } from "@/lib/feature-flags";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { createAuthToken } from "@/lib/auth-tokens";
import { sendEmail } from "@/lib/email";
import { signupSchema, normalizeAcquisitionSource } from "@/lib/signup-schema";
import { isAdminEmail } from "@/lib/admin";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://japan-coupon-five.vercel.app";

// 발송에 성공했을 때만 true. 메일 발송 실패가 회원가입 자체를 막지는 않지만, 실패했다는 사실은 사용자에게 알린다.
async function sendVerificationEmail(userId: string, email: string): Promise<boolean> {
  try {
    const token = await createAuthToken(userId, "email_verify");
    const url = `${SITE_URL}/verify-email?token=${token}`;
    const result = await sendEmail({
      to: email,
      subject: "【K-Coupon Japan】メールアドレスの確認",
      html: `
        <p>K-Coupon Japanにご登録いただきありがとうございます。</p>
        <p>以下のリンクをクリックして、メールアドレスの確認を完了してください（24時間有効）。</p>
        <p><a href="${url}">${url}</a></p>
      `,
    });
    return result.ok;
  } catch (err) {
    console.error("[signup] failed to create the verification token:", err instanceof Error ? err.name : "unknown error");
    return false;
  }
}

// LINE/Google은 인가 서버로 리다이렉트했다가 콜백으로 돌아오는 구조라, 그 사이에
// "동의 체크박스를 확인하고 눌렀다"는 사실을 auth.ts의 signIn 콜백까지 전달할 방법이
// 마땅치 않다. 짧게 사는 쿠키에 담아 콜백에서 읽는 방식으로 우회한다.
const CONSENT_COOKIE_MAX_AGE = 60 * 10; // 10분

// 가입 어뷰징 방지: 로그인과 달리 이메일은 매번 바꿔서 시도할 수 있으므로
// IP 기준으로 막는다. 1시간 동안 5번 넘게 시도하면 1시간 잠금.
const MAX_SIGNUP_ATTEMPTS = 5;
const SIGNUP_ATTEMPT_WINDOW_MS = 60 * 60 * 1000;
const SIGNUP_LOCKOUT_MS = 60 * 60 * 1000;

async function getClientIp(): Promise<string> {
  const store = await headers();
  return store.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

async function isSignupLocked(ip: string): Promise<boolean> {
  const { data: row } = await supabaseAdmin
    .from("signup_attempts")
    .select("locked_until")
    .eq("ip", ip)
    .maybeSingle();

  return !!row?.locked_until && new Date(row.locked_until) > new Date();
}

async function recordSignupAttempt(ip: string): Promise<void> {
  const now = new Date();
  const { data: row } = await supabaseAdmin
    .from("signup_attempts")
    .select("attempt_count, first_attempt_at")
    .eq("ip", ip)
    .maybeSingle();

  const windowExpired =
    !row || now.getTime() - new Date(row.first_attempt_at).getTime() > SIGNUP_ATTEMPT_WINDOW_MS;
  const attemptCount = windowExpired ? 1 : row.attempt_count + 1;

  await supabaseAdmin.from("signup_attempts").upsert({
    ip,
    attempt_count: attemptCount,
    first_attempt_at: windowExpired ? now.toISOString() : row.first_attempt_at,
    locked_until:
      attemptCount >= MAX_SIGNUP_ATTEMPTS ? new Date(now.getTime() + SIGNUP_LOCKOUT_MS).toISOString() : null,
  });
}

const SIGNUP_RATE_LIMIT_ERROR =
  "登録の試行回数が多すぎます。しばらくしてからもう一度お試しください。";

async function recordOAuthConsent(formData: FormData) {
  const agreeTerms = formData.get("agreeTerms") === "on";
  const agreePrivacy = formData.get("agreePrivacy") === "on";
  if (!agreeTerms || !agreePrivacy) return;

  const store = await cookies();
  const cookieOptions = {
    maxAge: CONSENT_COOKIE_MAX_AGE,
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
  };
  store.set("oauth_consent", "1", cookieOptions);
  if (formData.get("agreeMarketing") === "on") {
    store.set("oauth_consent_marketing", "1", cookieOptions);
  }
  // 광고 전용 페이지에서 온 경우 유입 경로를 함께 들고 간다(이메일 가입과 같은 기준으로 집계되게).
  const source = normalizeAcquisitionSource(formData.get("acquisitionSource"));
  if (source) store.set("oauth_source", source, cookieOptions);
}

export async function signupWithLine(formData: FormData) {
  const ip = await getClientIp();
  if (await isSignupLocked(ip)) {
    redirect("/signup?error=rate_limited");
  }
  await recordSignupAttempt(ip);
  await recordOAuthConsent(formData);
  const callbackUrl = safeRedirectPath(formData.get("callbackUrl"));
  await signIn("line", { redirectTo: callbackUrl });
}

export async function signupWithGoogle(formData: FormData) {
  const ip = await getClientIp();
  if (await isSignupLocked(ip)) {
    redirect("/signup?error=rate_limited");
  }
  await recordSignupAttempt(ip);
  await recordOAuthConsent(formData);
  const callbackUrl = safeRedirectPath(formData.get("callbackUrl"));
  await signIn("google", { redirectTo: callbackUrl });
}

export type SignupState = {
  error?: string;
};

export async function signup(
  _prevState: SignupState,
  formData: FormData
): Promise<SignupState> {
  if (!SIGNUPS_ENABLED) {
    return { error: "現在、会員登録機能を準備しています。" };
  }

  const ip = await getClientIp();
  if (await isSignupLocked(ip)) {
    return { error: SIGNUP_RATE_LIMIT_ERROR };
  }
  await recordSignupAttempt(ip);

  const parsed = signupSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    nickname: formData.get("nickname"),
    acquisitionSource: formData.get("acquisitionSource") || "direct",
  });

  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ??
        "入力内容を確認してください。",
    };
  }

  const { email, password, nickname, acquisitionSource } = parsed.data;

  if (formData.get("agreeTerms") !== "on" || formData.get("agreePrivacy") !== "on") {
    return {
      error: "利用規約とプライバシーポリシーへの同意が必要です。",
    };
  }

  const { data: existing } = await supabaseAdmin
    .from("users")
    .select("id")
    .eq("email", email)
    .maybeSingle();

  // 관리자 권한은 users.email이 ADMIN_EMAILS에 있는지로 정해진다(lib/admin.ts). 운영에서는 확인 메일이 나가지 않으므로,
  // 관리자 주소로 아직 계정이 없을 때 남이 그 주소로 먼저 가입해 관리자가 되는 일을 막는다.
  // (관리자 계정은 이미 있으므로 응답은 "이미 가입된 주소"와 똑같이 둔다. 새 관리자는 Google 로그인으로 만든다.)
  if (existing || isAdminEmail(email)) {
    return { error: "既に登録されているメールアドレスです。" };
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const now = new Date().toISOString();

  const { data: created, error: insertError } = await supabaseAdmin
    .from("users")
    .insert({
      email,
      password_hash: passwordHash,
      nickname,
      acquisition_source: acquisitionSource,
      terms_agreed_at: now,
      privacy_agreed_at: now,
      marketing_agreed_at: formData.get("agreeMarketing") === "on" ? now : null,
    })
    .select("id")
    .single();

  if (insertError || !created) {
    return {
      error:
        "登録に失敗しました。しばらくしてからもう一度お試しください。",
    };
  }

  const mailSent = await sendVerificationEmail(created.id, email);

  // 가입 직후 자동 로그인
  await signIn("credentials", {
    email,
    password,
    redirect: false,
  });

  const callbackUrl = safeRedirectPath(formData.get("callbackUrl"), "");
  const query = new URLSearchParams();
  if (callbackUrl) query.set("callbackUrl", callbackUrl);
  if (!mailSent) query.set("mail", "failed");
  const qs = query.toString();
  redirect(qs ? `/onboarding?${qs}` : "/onboarding");
}
