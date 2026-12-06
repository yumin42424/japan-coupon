import "server-only";
import * as Sentry from "@sentry/nextjs";

// Supabase(PostgREST)는 요청 한 번에 최대 1,000행(프로젝트 기본 max_rows)까지만 돌려준다.
// 통계·랭킹처럼 "전부 세야 하는" 곳에서 한 번만 읽으면, 기록이 1,000건을 넘는 순간 숫자가 1,000에서 멈춘다.
// 그래서 1,000행씩 나눠 끝까지 읽는다. 페이지가 밀리지 않도록 호출하는 쪽은 반드시 고유한 정렬(order)을 걸어야 한다.
const PAGE_SIZE = 1000;
// 안전장치: 20만 행을 넘으면 멈추고 알린다(그 규모가 되면 DB 집계 함수로 옮겨야 한다).
const MAX_PAGES = 200;

type PageQuery<T> = (
  from: number,
  to: number
) => PromiseLike<{ data: T[] | null; error: { code?: string; message: string } | null }>;

// 읽다가 오류가 나면 일부만 센 숫자를 정답처럼 보여 주지 않도록 예외를 던진다(화면은 오류 안내로 바뀐다).
export async function fetchAllRows<T>(label: string, page: PageQuery<T>): Promise<T[]> {
  const rows: T[] = [];
  for (let i = 0; i < MAX_PAGES; i++) {
    const from = i * PAGE_SIZE;
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) {
      throw new Error(`${label}: read failed on page ${i + 1} (${error.code ?? "no-code"})`);
    }
    const chunk = data ?? [];
    rows.push(...chunk);
    if (chunk.length < PAGE_SIZE) return rows;
  }
  Sentry.captureMessage(`${label}: stopped after ${MAX_PAGES * PAGE_SIZE} rows — move this count into a database aggregate`, {
    level: "warning",
  });
  return rows;
}
