// 관리자 목록 화면(검색·필터·정렬·페이지)에서 같이 쓰는 순수 함수.
// 클라이언트 컴포넌트에서도 불러올 수 있게, DB·세션을 건드리는 모듈은 여기서 import 하지 않는다.
import { sanitizeKeyword } from "@/lib/coupon-list";

export const ADMIN_PAGE_SIZE = 20;
const MAX_PAGE = 5000;

export type RawParams = Record<string, string | string[] | undefined>;

// 같은 이름이 두 번 오면(?q=a&q=b) Next가 배열로 넘겨 준다 — 첫 값만 쓴다.
export function first(v: unknown): string {
  const one = Array.isArray(v) ? v[0] : v;
  return typeof one === "string" ? one : "";
}

// 허용된 값이 아니면 undefined(= 그 조건 없음).
export function oneOf<T extends string>(value: string, allowed: readonly T[]): T | undefined {
  return allowed.find((a) => a === value);
}

// 잘못된 페이지 번호(음수·소수·문자·너무 큰 값)는 1페이지 또는 상한으로 맞춘다.
export function pageOf(v: unknown): number {
  const n = Number(first(v));
  return Number.isInteger(n) && n >= 1 ? Math.min(n, MAX_PAGE) : 1;
}

// Supabase의 range(from, to)는 양 끝을 포함한다.
export function rangeOf(page: number, size: number = ADMIN_PAGE_SIZE): { from: number; to: number } {
  const from = (Math.max(1, page) - 1) * size;
  return { from, to: from + size - 1 };
}

export function pageCount(total: number, size: number = ADMIN_PAGE_SIZE): number {
  if (!Number.isFinite(total) || total <= 0) return 1;
  return Math.max(1, Math.ceil(total / size));
}

// 검색어: 앞뒤 공백을 떼고 60자까지만 받는다.
export function keywordOf(v: unknown): string {
  return first(v).trim().slice(0, 60);
}

// or() 필터에 넣는 검색어. 운영 중인 공개 쿠폰 목록(/coupons)과 같은 방식으로,
// PostgREST 문법 기호(쉼표·괄호·따옴표·백슬래시)와 와일드카드(% _ *)를 빼고 쓴다.
export function orKeyword(keyword: string): string {
  return sanitizeKeyword(keyword);
}

// 한 컬럼만 찾는 ilike 용 패턴. % _ \ 는 글자 그대로 찾도록 앞에 \ 를 붙이고,
// PostgREST가 % 로 바꿔 읽는 * 는 뺀다. (이메일의 . 이나 _ 도 그대로 검색된다)
export function likeExact(term: string): string {
  const cleaned = term.replace(/\*/g, " ").replace(/\s+/g, " ").trim();
  return `%${cleaned.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

type ParamValue = string | number | undefined | null;

// 목록 주소 만들기. 빈 값과 1페이지는 주소에서 생략한다.
export function listHref(basePath: string, params: Record<string, ParamValue>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    if (key === "page" && Number(value) <= 1) continue;
    sp.set(key, String(value));
  }
  const qs = sp.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

// 삭제 같은 처리 뒤에 "보던 목록 조건"으로 돌아가기 위한 값. 폼에 실려 오는 값이라 그대로 믿지 않고,
// 허용한 이름만 골라 길이를 제한한다(경로는 각 액션이 고정해서 쓰므로 다른 주소로 보낼 수 없다).
export function safeReturnParams(raw: unknown, allowed: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  if (typeof raw !== "string" || raw.length > 600) return out;
  const sp = new URLSearchParams(raw);
  for (const key of allowed) {
    const value = sp.get(key);
    if (value) out[key] = value.slice(0, 80);
  }
  return out;
}

// 화면이 지금 보고 있는 목록 조건을 문자열로(삭제 버튼에 실어 보낸다).
export function returnQuery(params: Record<string, ParamValue>): string {
  return listHref("", params).replace(/^\?/, "");
}

export type NoticeTone = "success" | "error" | "info";
export type NoticeEntry = { tone: NoticeTone; text: string };

// ?notice=... 값에 해당하는 안내 문구. 모르는 값이면 아무것도 보여 주지 않는다.
export function noticeFor(code: unknown, map: Record<string, NoticeEntry>): NoticeEntry | null {
  const key = first(code);
  return key && Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
}
