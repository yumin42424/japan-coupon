export const BOARD_CATEGORIES = [
  // 旅の自慢: 다녀온 후기·자랑을 올리는 곳(좋아요가 많으면 「ベスト」). 맨 앞에 둔다.
  { value: "boast", ja: "旅の自慢" },
  { value: "first_time", ja: "初めての韓国" },
  { value: "gourmet", ja: "グルメ" },
  { value: "beauty", ja: "美容" },
  { value: "shopping", ja: "ショッピング" },
  { value: "cafe", ja: "カフェ" },
  { value: "hotel", ja: "ホテル" },
  { value: "transit", ja: "交通" },
  { value: "other", ja: "その他" },
] as const;

export type BoardCategory = (typeof BOARD_CATEGORIES)[number]["value"];

export const DEFAULT_BOARD_CATEGORY: BoardCategory = "other";

export function isBoardCategory(value: unknown): value is BoardCategory {
  return BOARD_CATEGORIES.some((c) => c.value === value);
}
