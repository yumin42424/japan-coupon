# 디자인 규칙 (2026-12 리뉴얼)

정의는 전부 `src/app/globals.css` 한 곳에 있다. 새 화면을 만들 때는 아래 클래스만 쓰고, 색·둥글기·그림자를 화면마다 따로 정하지 않는다.

## 1. 방향

- 종이(미색 바탕) · 먹(짙은 갈흑 글자) · 홍색 하나. 그 사이의 회색 외에는 색을 쓰지 않는다.
- 홍색은 "눌러야 하는 주요 버튼"과 "할인 숫자"에만 쓴다. 글자 링크는 먹색 굵은 글자 + 밑줄.
- 모서리는 2px, 카드 그림자는 없다. 구분은 선과 바탕 띠(`bg-background-alt`)로 한다.
- 쓰지 않는 것: 그라데이션, 흐림 효과, 알약 모양 버튼·꼬리표, 동그란 아이콘 상자, 올라오는 애니메이션, 메뉴·라벨 앞 아이콘, 이모지.

## 2. 색

| 이름 | 값 | 쓰는 곳 |
|---|---|---|
| `background` | #f7f4ee | 기본 바탕 |
| `background-alt` | #efeae1 | 띠(필터, 안내, 구분 구역) |
| `foreground` / `ink` | #191613 | 글자, 진한 선, 먹색 띠(푸터·이용 방법) |
| `card` | #fffdf9 | 카드·입력칸 바탕 |
| `border` | #dbd4c8 | 옅은 선(목록, 카드 테두리) |
| `muted` | #5a544c | 보조 글자 |
| `primary` | #cd2e3a (글자는 #b3242f) | 주요 버튼, 할인 표시 |
| `success` | #1a6e42 | "게재 중·이용 완료" 같은 정상 상태 |

## 3. 글자

- 제목(`h1`, `h2`, `.font-display`)은 명조(일본어 Zen Old Mincho 700, 한국어 Noto Serif KR 700). 본문·버튼·작은 제목은 기기 기본 고딕(웹폰트를 내려받지 않는다).
- 크기는 `.text-display` `.text-h1` `.text-h2` `.text-h3` `.text-body-lg` `.text-body` `.text-caption` `.text-label` 만 쓴다.
- `.eyebrow`: 제목 위 작은 영문 표기(Coupons, Ranking 등). `.num`: 가격·날짜·순위 같은 숫자.

## 4. 부품 클래스

| 클래스 | 용도 |
|---|---|
| `.btn` + `.btn-primary` / `.btn-ink` / `.btn-outline` / `.btn-quiet` / `.btn-on-ink` | 버튼(홍색 / 먹색 / 먹 테두리 / 옅은 테두리 / 먹색 띠 위). 크기는 `.btn-sm` `.btn-lg` |
| `.field` `.field-label` | 입력칸과 그 이름표 |
| `.tag` + `.tag-solid` / `.tag-ink` | 상태 꼬리표. 색은 `text-primary` `text-success` `text-muted` 로만 바꾼다 |
| `.chip` | 필터 버튼. 고른 것은 `aria-current="true"` 또는 `.chip-on` (먹색 채움) |
| `.rule-top` | 구역 위 진한 선 |

## 5. 공용 컴포넌트

| 파일 | 용도 |
|---|---|
| `src/components/page-header.tsx` | 목록형 페이지의 머리(영문 표기 + 제목 + 설명 + 돌아가기) |
| `src/components/section-heading.tsx` | 한 페이지 안의 구역 제목 |
| `src/components/coupon-card.tsx` | 쿠폰 카드(사진 3:2, 할인율 깃발, 꼬리표) |
| `src/components/empty-state.tsx` | 내용이 없을 때의 안내 |
| `src/components/confirm-submit.tsx` | 삭제처럼 되돌릴 수 없는 버튼 앞에 확인 창 |
| `src/components/admin/*` | 관리자 화면 전용(머리, 수치 칸, 상태 표시, 필터 줄, 쪽 넘김, 알림) |

## 6. 화면 규칙

- 휴대폰이 기준이다. 본문 폭은 글 위주 `max-w-3xl`, 목록 `max-w-6xl`. 좌우 여백 `px-5 sm:px-6`.
- 방문자 화면의 글자는 `t("일본어 원문")` 으로 쓰고 12개 사전에 번역을 넣는다(`npm test` 가 빠진 것을 잡는다). 관리자 화면은 한국어 고정.
- 쿠폰·매장 사진이 없을 때는 분류 사진에 「写真はイメージです」를 함께 표시한다.
