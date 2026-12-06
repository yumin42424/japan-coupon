// 매장 일괄 등록: 매장이 보내 준 정보(정해진 양식의 "항목: 값" 줄)를 읽어 매장·쿠폰 초안으로 바꾼다.
// 순수 함수라서 단위 테스트한다. (테스트가 tsc로 이 파일만 컴파일하므로 "@/" 별칭 대신 상대 경로를 쓴다)
import { CATEGORIES, AREAS, type CategoryValue, type AreaValue } from "./taxonomy";

export const MAX_IMPORT_STORES = 30;
export const MAX_IMPORT_CHARS = 20_000;
export const DEFAULT_VALID_DAYS = 180;

// 카카오톡 등으로 매장에 보내서 채워 달라고 할 양식. 매장이 여러 곳이면 사이에 --- 한 줄.
export const STORE_IMPORT_TEMPLATE = `매장명:
업종: (피부과 / 뷰티 / 카페 / 맛집 / 쇼핑 / 호텔 / 관광)
지역: (명동 / 홍대 / 강남 / 압구정 / 청담 / 성수 / 동대문 / 이태원 / 잠실 / 부산 / 제주)
주소:
구글지도 링크:
영업시간:
예약 방법:
할인율: 10
이용 조건:
일본어 대응: 예
---`;

type Field =
  | "name" | "category" | "area" | "address" | "hours" | "reservation" | "discount"
  | "condition" | "map" | "coords" | "until" | "japanese" | "quantity";

// 항목 이름(공백 제거·소문자) → 필드. 한국어·일본어·영어를 받는다.
const KEYS: Record<string, Field> = {};
const addKeys = (field: Field, names: string[]) => names.forEach((n) => (KEYS[n.replace(/\s/g, "").toLowerCase()] = field));
addKeys("name", ["매장명", "매장 이름", "상호", "상호명", "가게 이름", "병원명", "店舗名", "店名", "name"]);
addKeys("category", ["업종", "카테고리", "분류", "業種", "カテゴリ", "category"]);
addKeys("area", ["지역", "동네", "위치", "エリア", "地域", "area"]);
addKeys("address", ["주소", "住所", "address"]);
addKeys("hours", ["영업시간", "운영시간", "진료시간", "営業時間", "hours"]);
addKeys("reservation", ["예약", "예약 방법", "예약방법", "연락처", "予約", "予約方法", "reservation"]);
addKeys("discount", ["할인율", "할인", "할인율(%)", "割引率", "割引", "discount"]);
addKeys("condition", ["이용 조건", "이용조건", "조건", "주의사항", "利用条件", "condition"]);
addKeys("map", ["구글지도 링크", "구글지도", "구글맵", "지도 링크", "지도", "googlemap", "googlemaps", "map", "地図", "Googleマップ"]);
addKeys("coords", ["좌표", "위도경도", "위도, 경도", "座標", "coords"]);
addKeys("until", ["종료일", "쿠폰 종료일", "유효기간", "기간", "終了日", "until"]);
addKeys("japanese", ["일본어 대응", "일본어대응", "일본어", "日本語対応", "japanese"]);
addKeys("quantity", ["선착순", "선착순 수량", "수량", "先着", "先着順", "quantity"]);

// 업종·지역 별칭. 압구정·청담처럼 목록에 없는 동네는 가까운 지역으로 묶는다.
const CATEGORY_ALIASES: Record<string, CategoryValue> = {};
const AREA_ALIASES: Record<string, AreaValue> = {};
for (const c of CATEGORIES) [c.value, c.ja, c.ko].forEach((n) => (CATEGORY_ALIASES[n.toLowerCase()] = c.value));
for (const a of AREAS) [a.value, a.ja, a.ko].forEach((n) => (AREA_ALIASES[n.toLowerCase()] = a.value));
const alias = <T>(map: Record<string, T>, value: T, names: string[]) => names.forEach((n) => (map[n.toLowerCase()] = value));
alias(CATEGORY_ALIASES, "medical", ["피부과", "성형외과", "병원", "의원", "클리닉", "치과", "한의원", "皮膚科", "クリニック", "美容医療"]);
alias(CATEGORY_ALIASES, "beauty", ["미용실", "헤어", "헤어샵", "네일", "에스테틱", "피부관리", "화장품", "코스메틱", "コスメ"]);
alias(CATEGORY_ALIASES, "cafe", ["커피", "디저트", "베이커리", "빵집"]);
alias(CATEGORY_ALIASES, "gourmet", ["식당", "음식점", "레스토랑", "고기", "한식", "グルメ", "レストラン"]);
alias(CATEGORY_ALIASES, "hotel", ["숙박", "게스트하우스", "모텔"]);
alias(CATEGORY_ALIASES, "tour", ["투어", "체험"]);
alias(AREA_ALIASES, "gangnam", ["압구정", "청담", "신사", "가로수길", "논현", "역삼", "선릉", "삼성동", "압구정로데오", "狎鴎亭", "清潭"]);
alias(AREA_ALIASES, "hongdae", ["연남", "연남동", "합정", "망원", "신촌"]);
alias(AREA_ALIASES, "myeongdong", ["을지로", "남대문", "회현", "충무로"]);
alias(AREA_ALIASES, "seongsu", ["성수동", "뚝섬", "서울숲"]);
alias(AREA_ALIASES, "dongdaemun", ["동대문역사문화공원", "종로", "광장시장"]);
alias(AREA_ALIASES, "itaewon", ["한남", "한남동", "해방촌"]);
alias(AREA_ALIASES, "jamsil", ["송파", "롯데월드"]);
alias(AREA_ALIASES, "busan", ["해운대", "서면", "광안리", "남포동"]);
alias(AREA_ALIASES, "jeju", ["제주도", "서귀포"]);

const lookup = <T>(map: Record<string, T>, raw: string): T | undefined => {
  const v = raw.replace(/\s/g, "").toLowerCase();
  if (map[v]) return map[v];
  // "강남구 압구정동" 처럼 긴 값이면 아는 이름이 들어 있는지 본다(긴 이름부터)
  const names = Object.keys(map).sort((a, b) => b.length - a.length);
  const hit = names.find((n) => n.length >= 2 && v.includes(n));
  return hit ? map[hit] : undefined;
};

// 한국 범위 좌표만 인정한다(위도·경도를 뒤바꿔 넣는 실수 방지 — 관리자 화면과 같은 규칙).
export function inKorea(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= 33 && lat <= 39 && lng >= 124 && lng <= 132;
}

export function parseCoordsText(raw: string): { lat: number; lng: number } | null {
  const m = raw.match(/(-?\d{1,3}\.\d+)\s*[,\s]\s*(-?\d{1,3}\.\d+)/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return inKorea(lat, lng) ? { lat, lng } : null;
}

// 구글 지도 주소(짧은 링크를 따라간 뒤의 최종 주소)에서 좌표를 꺼낸다. 장소 핀(!3d!4d)이 화면 중심(@)보다 정확하다.
export function coordsFromMapUrl(url: string): { lat: number; lng: number } | null {
  const decoded = (() => {
    try {
      return decodeURIComponent(url);
    } catch {
      return url;
    }
  })();
  const pin = decoded.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (pin && inKorea(Number(pin[1]), Number(pin[2]))) return { lat: Number(pin[1]), lng: Number(pin[2]) };
  const at = decoded.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (at && inKorea(Number(at[1]), Number(at[2]))) return { lat: Number(at[1]), lng: Number(at[2]) };
  const q = decoded.match(/[?&](?:q|ll|query|center)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/);
  if (q && inKorea(Number(q[1]), Number(q[2]))) return { lat: Number(q[1]), lng: Number(q[2]) };
  return null;
}

// 서버가 따라가도 되는 지도 주소인가(https + 구글 지도 도메인만 — 임의 주소로 서버가 요청을 보내지 않게).
const MAP_HOSTS = new Set(["maps.app.goo.gl", "goo.gl", "maps.google.com", "www.google.com", "google.com", "www.google.co.kr", "google.co.kr", "www.google.co.jp", "google.co.jp"]);
export function isAllowedMapUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || !MAP_HOSTS.has(u.hostname)) return false;
    if (u.hostname === "goo.gl" && !u.pathname.startsWith("/maps")) return false;
    if (u.hostname.includes("google.") && u.hostname !== "maps.google.com" && !u.pathname.startsWith("/maps")) return false;
    return true;
  } catch {
    return false;
  }
}

export type StoreDraft = {
  name: string;
  category: CategoryValue | null;
  area: AreaValue | null;
  address: string | null;
  businessHours: string | null;
  reservationInfo: string | null;
  discountPercent: number | null;
  usageCondition: string | null;
  validTo: string; // YYYY-MM-DD
  lineAvailable: boolean;
  quantityLimit: number | null;
  latitude: number | null;
  longitude: number | null;
  mapUrl: string | null;
  problems: string[]; // 이것이 있으면 등록하지 않는다
  warnings: string[]; // 등록은 하지만 확인이 필요한 것
};

const DATE_RE = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/;
function normalizeDate(raw: string): string | null {
  const m = raw.trim().match(DATE_RE);
  if (!m) return null;
  const iso = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// 양식에서 괄호 안 안내 문구만 남긴 칸은 빈 칸으로 본다. 예: "업종: (피부과 / 뷰티 / …)"
const isPlaceholder = (v: string) => /^\(.*\)$/.test(v.trim());

export function splitBlocks(text: string): string[] {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*(?:-{3,}|={3,})\s*(?:\n|$)/)
    .map((b) => b.trim())
    .filter((b) => b.length > 0 && /[:：]/.test(b));
}

export function parseStoreBlock(block: string, today: string): StoreDraft {
  const values: Partial<Record<Field, string>> = {};
  for (const line of block.split("\n")) {
    const m = line.match(/^\s*([^:：]{1,20})\s*[:：]\s*(.*)$/);
    if (!m) continue;
    const field = KEYS[m[1].replace(/\s/g, "").toLowerCase()];
    const value = m[2].trim();
    if (field && value && !isPlaceholder(value) && values[field] === undefined) values[field] = value;
  }
  const problems: string[] = [];
  const warnings: string[] = [];

  const name = (values.name ?? "").slice(0, 200);
  if (!name) problems.push("매장명이 없습니다");
  else if (name.length > 100) problems.push("매장명이 100자를 넘습니다");

  const category = values.category ? lookup(CATEGORY_ALIASES, values.category) ?? null : null;
  if (!values.category) problems.push("업종이 없습니다");
  else if (!category) problems.push(`업종을 알 수 없습니다: ${values.category}`);

  const area = values.area ? lookup(AREA_ALIASES, values.area) ?? null : null;
  if (!values.area) problems.push("지역이 없습니다");
  else if (!area) problems.push(`지역을 알 수 없습니다: ${values.area}`);

  let discountPercent: number | null = null;
  if (values.discount) {
    const m = values.discount.match(/(\d{1,3})/);
    const n = m ? Number(m[1]) : NaN;
    if (Number.isInteger(n) && n >= 1 && n <= 100) discountPercent = n;
    else problems.push(`할인율은 1~100 숫자로 적어 주세요: ${values.discount}`);
  } else {
    problems.push("할인율이 없습니다");
  }

  let latitude: number | null = null;
  let longitude: number | null = null;
  if (values.coords) {
    const c = parseCoordsText(values.coords);
    if (c) ({ lat: latitude, lng: longitude } = c);
    else warnings.push("좌표를 읽지 못했습니다(한국 범위의 '위도, 경도'인지 확인)");
  }
  let mapUrl: string | null = null;
  if (values.map) {
    const urlMatch = values.map.match(/https?:\/\/\S+/);
    if (urlMatch && isAllowedMapUrl(urlMatch[0])) {
      mapUrl = urlMatch[0];
      if (latitude === null) {
        const c = coordsFromMapUrl(mapUrl);
        if (c) ({ lat: latitude, lng: longitude } = c);
      }
    } else {
      warnings.push("구글지도 링크가 아닙니다(좌표 없이 등록됩니다)");
    }
  }

  let validTo = addDays(today, DEFAULT_VALID_DAYS);
  if (values.until) {
    const d = normalizeDate(values.until);
    if (!d) problems.push(`종료일은 2027-06-30 형식으로 적어 주세요: ${values.until}`);
    else if (d < today) problems.push("종료일이 오늘보다 앞입니다");
    else validTo = d;
  } else {
    warnings.push(`종료일이 없어 ${validTo}(오늘부터 ${DEFAULT_VALID_DAYS}일)로 정했습니다`);
  }

  let quantityLimit: number | null = null;
  if (values.quantity) {
    const n = Number(values.quantity.replace(/[^\d]/g, ""));
    if (Number.isInteger(n) && n >= 1 && n <= 1_000_000) quantityLimit = n;
    else warnings.push(`선착순 수량을 읽지 못해 제한 없이 등록합니다: ${values.quantity}`);
  }

  const japanese = values.japanese ?? "";
  const lineAvailable = /^(예|네|가능|있음|o|y|yes|true|可|はい|○)/i.test(japanese.trim());

  const clip = (v: string | undefined, max: number) => (v ? v.slice(0, max) : null);
  return {
    name,
    category,
    area,
    address: clip(values.address, 200),
    businessHours: clip(values.hours, 200),
    reservationInfo: clip(values.reservation, 300),
    discountPercent,
    usageCondition: clip(values.condition, 300),
    validTo,
    lineAvailable,
    quantityLimit,
    latitude,
    longitude,
    mapUrl,
    problems,
    warnings,
  };
}

export function parseStoreImport(text: string, today: string): { drafts: StoreDraft[]; error?: string } {
  if (text.length > MAX_IMPORT_CHARS) return { drafts: [], error: `입력이 너무 깁니다(${MAX_IMPORT_CHARS.toLocaleString()}자 이내)` };
  const blocks = splitBlocks(text);
  if (blocks.length === 0) return { drafts: [], error: "읽을 수 있는 매장 정보가 없습니다(양식의 '항목: 값' 줄을 확인)" };
  if (blocks.length > MAX_IMPORT_STORES) return { drafts: [], error: `한 번에 ${MAX_IMPORT_STORES}곳까지 등록할 수 있습니다` };
  const drafts = blocks.map((b) => parseStoreBlock(b, today));
  // 같은 입력 안에서 매장명이 겹치면 실수일 가능성이 높다
  const seen = new Map<string, number>();
  drafts.forEach((d) => seen.set(d.name, (seen.get(d.name) ?? 0) + 1));
  drafts.forEach((d) => {
    if (d.name && (seen.get(d.name) ?? 0) > 1) d.problems.push("같은 매장명이 두 번 이상 있습니다");
  });
  return { drafts };
}

// 쿠폰 문구는 할인율에서만 만든다(확인되지 않은 혜택·조건을 지어내지 않는다). 관리자가 공개 전에 고칠 수 있다.
export function couponTextFor(percent: number): { title: string; discountInfo: string } {
  return { title: `お会計${percent}%OFF`, discountInfo: `お会計金額から${percent}%割引` };
}
