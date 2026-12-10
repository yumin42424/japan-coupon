import { z } from "zod";

// 이메일 가입 입력 검증. 서버 액션 파일 밖으로 분리해 단위 테스트한다 (동작은 그대로).
export const signupSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("正しいメールアドレスを入力してください。"),
  password: z
    .string()
    .min(8, "パスワードは8文字以上で入力してください。")
    .max(128, "パスワードは128文字以内で入力してください。"),
  nickname: z
    .string()
    .trim()
    .min(1, "ニックネームを入力してください。")
    .max(30, "ニックネームは30文字以内で入力してください。"),
  // hidden 필드라서 외부에서 임의 문자열이 들어올 수 있다 — 유입경로 통계가 오염되지 않게 안전한 토큰 형태만 허용.
  acquisitionSource: z
    .string()
    .trim()
    .max(40)
    .regex(/^[A-Za-z0-9_-]+$/)
    .catch("direct"),
});

// 소셜(LINE·Google) 가입은 인가 서버를 왕복하므로, 광고 전용 페이지(/lp)에서 넘어온 유입 경로를 쿠키로 들고 간다.
// 쿠키 값은 사용자가 바꿀 수 있으므로 읽을 때도 같은 규칙으로 다시 거른다. 값이 없거나 "direct"이면 null.
const ACQUISITION_RE = /^[A-Za-z0-9_-]{1,40}$/;
export function normalizeAcquisitionSource(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!ACQUISITION_RE.test(value) || value === "direct") return null;
  return value;
}
