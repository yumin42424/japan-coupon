// 화면을 그리는 함수(컴포넌트) 안에서는 현재 시각을 직접 읽지 않는다 — 여기서 계산해서 넘긴다.
import { dateKST as isoToKstDate } from "@/lib/date";

// 지금 시각(ISO). 공지의 게시 여부(published_at <= 지금)처럼 "지금 기준" 조건에 쓴다.
export function nowIso(): string {
  return new Date(Date.now()).toISOString();
}

// n일 전 시각(ISO). "최근 7일" 같은 집계의 시작점.
export function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

// ISO 시각 → 한국 날짜 "YYYY-MM-DD". 값이 없거나 이상하면 "—".
export function dateKST(iso: string | null | undefined): string {
  return isoToKstDate(iso) || "—";
}
