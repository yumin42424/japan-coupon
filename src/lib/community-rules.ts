// 커뮤니티(게시판) 규칙. 순수 함수라서 단위 테스트한다. (테스트가 tsc로 이 파일만 컴파일하므로 "@/" 별칭을 쓰지 않는다)

export const MAX_POST_PHOTOS = 4;
export const MAX_COMMENT_LENGTH = 1000;
// 「ベスト」: 좋아요가 이 수 이상이고 별로예요보다 많은 글. (상품을 줄지는 운영이 정한다 — 화면은 표시만)
export const BEST_POST_MIN_LIKES = 10;

export type VoteValue = 1 | -1;
export type VoteCounts = { up: number; down: number };

// 같은 버튼을 다시 누르면 취소, 다른 버튼을 누르면 그쪽으로 바꾼다.
export function nextVote(current: VoteValue | null, pressed: VoteValue): VoteValue | null {
  return current === pressed ? null : pressed;
}

export function isVoteValue(value: unknown): value is VoteValue {
  return value === 1 || value === -1;
}

export function isBestPost(c: VoteCounts): boolean {
  return c.up >= BEST_POST_MIN_LIKES && c.up > c.down;
}

export type PostSort = "new" | "popular";
export function parsePostSort(raw: unknown): PostSort {
  return raw === "popular" ? "popular" : "new";
}

// 인기순: (좋아요 - 별로예요) 큰 순 → 좋아요 많은 순 → 최신 순. 최신순: 작성 시각 역순.
export function sortPosts<T extends { created_at: string; votes: VoteCounts }>(posts: T[], sort: PostSort): T[] {
  const copy = [...posts];
  if (sort === "new") return copy.sort((a, b) => b.created_at.localeCompare(a.created_at));
  return copy.sort(
    (a, b) =>
      b.votes.up - b.votes.down - (a.votes.up - a.votes.down) ||
      b.votes.up - a.votes.up ||
      b.created_at.localeCompare(a.created_at)
  );
}

// 투표 행들을 글별 개수로.
export function countVotes(rows: { post_id: string; value: number }[]): Map<string, VoteCounts> {
  const map = new Map<string, VoteCounts>();
  for (const r of rows) {
    const c = map.get(r.post_id) ?? { up: 0, down: 0 };
    if (r.value === 1) c.up += 1;
    else if (r.value === -1) c.down += 1;
    map.set(r.post_id, c);
  }
  return map;
}

export type CommentCheck = { ok: true; body: string } | { ok: false; error: "empty" | "too_long" };
export function checkComment(raw: unknown): CommentCheck {
  const body = typeof raw === "string" ? raw.trim() : "";
  if (!body) return { ok: false, error: "empty" };
  if (body.length > MAX_COMMENT_LENGTH) return { ok: false, error: "too_long" };
  return { ok: true, body };
}

// 신고 사유. 화면에는 일본어 원문을 번역해서 보여 준다.
export const REPORT_REASONS = [
  { value: "spam", ja: "スパム・広告" },
  { value: "inappropriate", ja: "不適切な内容" },
  { value: "personal_info", ja: "個人情報の掲載" },
  { value: "other", ja: "その他" },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]["value"];
export const MAX_REPORT_DETAIL = 500;

export function isReportReason(value: unknown): value is ReportReason {
  return REPORT_REASONS.some((r) => r.value === value);
}

// 신고 상세(선택). 비어 있으면 null, 너무 길면 잘라서 받는다.
export function cleanReportDetail(raw: unknown): string | null {
  const text = typeof raw === "string" ? raw.trim() : "";
  return text ? text.slice(0, MAX_REPORT_DETAIL) : null;
}

// 신고를 대상별로 묶어 많이 신고된 순으로(같으면 최근 신고 순).
export type ReportRow = { target_type: "post" | "comment"; target_id: string; reason: string; detail: string | null; created_at: string };
export type ReportGroup = { targetType: "post" | "comment"; targetId: string; count: number; reasons: Record<string, number>; details: string[]; latest: string };
export function groupReports(rows: ReportRow[]): ReportGroup[] {
  const map = new Map<string, ReportGroup>();
  for (const r of rows) {
    const key = `${r.target_type}:${r.target_id}`;
    const g = map.get(key) ?? { targetType: r.target_type, targetId: r.target_id, count: 0, reasons: {}, details: [], latest: r.created_at };
    g.count += 1;
    g.reasons[r.reason] = (g.reasons[r.reason] ?? 0) + 1;
    if (r.detail) g.details.push(r.detail);
    if (r.created_at > g.latest) g.latest = r.created_at;
    map.set(key, g);
  }
  return [...map.values()].sort((a, b) => b.count - a.count || b.latest.localeCompare(a.latest));
}
