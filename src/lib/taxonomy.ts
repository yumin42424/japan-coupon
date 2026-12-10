// stores/coupons/user_interest_* 테이블에서 공통으로 쓰는 카테고리·지역 값.
// value는 DB에 저장되는 값, ja/ko는 화면 표시용.

export const CATEGORIES = [
  { value: "gourmet", ja: "グルメ", ko: "맛집", en: "Gourmet" },
  { value: "beauty", ja: "美容", ko: "뷰티", en: "Beauty" },
  { value: "medical", ja: "美容医療・クリニック", ko: "의료", en: "Clinic" },
  { value: "shopping", ja: "ショッピング", ko: "쇼핑", en: "Shopping" },
  { value: "cafe", ja: "カフェ", ko: "카페", en: "Cafe" },
  { value: "tour", ja: "観光", ko: "관광", en: "Sightseeing" },
  { value: "transport", ja: "交通", ko: "교통", en: "Transport" },
  { value: "hotel", ja: "ホテル", ko: "호텔", en: "Hotel" },
] as const;

export const AREAS = [
  { value: "myeongdong", ja: "明洞", ko: "명동", en: "Myeongdong" },
  { value: "hongdae", ja: "弘大", ko: "홍대", en: "Hongdae" },
  { value: "gangnam", ja: "江南", ko: "강남", en: "Gangnam" },
  { value: "seongsu", ja: "聖水", ko: "성수", en: "Seongsu" },
  { value: "dongdaemun", ja: "東大門", ko: "동대문", en: "Dongdaemun" },
  { value: "itaewon", ja: "梨泰院", ko: "이태원", en: "Itaewon" },
  { value: "jamsil", ja: "蚕室", ko: "잠실", en: "Jamsil" },
  { value: "busan", ja: "釜山", ko: "부산", en: "Busan" },
  { value: "jeju", ja: "済州", ko: "제주", en: "Jeju" },
] as const;

// 이름 옆에 작게 붙이는 라틴 표기. 화면 언어의 이름이 이미 같은 글자면(영어 화면 등) 붙이지 않는다.
export function latinLabel(shown: string, en: string): string | null {
  const norm = (v: string) => v.toLowerCase().replace(/[^a-z]/g, "");
  return norm(shown) === norm(en) ? null : en;
}

export type CategoryValue = (typeof CATEGORIES)[number]["value"];
export type AreaValue = (typeof AREAS)[number]["value"];
