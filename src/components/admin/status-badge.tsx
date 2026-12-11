// 상태 꼬리표. globals.css 의 .tag 위에 얹는다(각진 선 테두리, 알약 모양 아님).
//   live   : 지금 공개·동작 중 (먹색 바탕)
//   warn   : 확인이 필요한 상태 (홍색 선)
//   alert  : 강하게 알려야 하는 상태 (홍색 바탕) — 아껴 쓴다
//   off    : 꺼짐·종료 (회색 선)
//   plain  : 단순 구분 (먹색 선)
export type BadgeTone = "live" | "warn" | "alert" | "off" | "plain";

const TONE_CLASS: Record<BadgeTone, string> = {
  live: "tag tag-ink",
  warn: "tag text-primary",
  alert: "tag tag-solid",
  off: "tag text-muted",
  plain: "tag text-foreground",
};

export function StatusBadge({ tone = "plain", children }: { tone?: BadgeTone; children: React.ReactNode }) {
  return <span className={TONE_CLASS[tone]}>{children}</span>;
}
