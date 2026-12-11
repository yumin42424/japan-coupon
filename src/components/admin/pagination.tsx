import Link from "next/link";

// 이전 / 다음과 "현재 / 전체". 검색어·필터 같은 다른 주소 조건은 그대로 두고 page 만 바꾼다.
export function Pagination({
  basePath,
  params = {},
  page,
  totalPages,
  total,
  unit = "건",
}: {
  basePath: string;
  params?: Record<string, string | number | undefined | null>;
  page: number;
  totalPages: number;
  total?: number;
  unit?: string;
}) {
  const hrefFor = (target: number) => {
    const sp = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (key === "page" || value === undefined || value === null || value === "") continue;
      sp.set(key, String(value));
    }
    if (target > 1) sp.set("page", String(target));
    const qs = sp.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  const hasPrev = page > 1;
  const hasNext = page < totalPages;
  const linkClass = "btn btn-quiet btn-sm";
  const offClass = "btn btn-quiet btn-sm cursor-not-allowed opacity-50";

  return (
    <nav aria-label="페이지 이동" className="flex flex-wrap items-center justify-between gap-3 text-caption">
      <p className="text-muted">
        {typeof total === "number" && (
          <>
            전체 <span className="num text-foreground">{total.toLocaleString("ko-KR")}</span>
            {unit}
          </>
        )}
      </p>
      <div className="flex items-center gap-3">
        {hasPrev ? (
          <Link href={hrefFor(page - 1)} rel="prev" className={linkClass}>
            이전
          </Link>
        ) : (
          <span aria-disabled="true" className={offClass}>
            이전
          </span>
        )}
        <span className="num" aria-label={`${totalPages}쪽 중 ${page}쪽`}>
          {page} / {totalPages}
        </span>
        {hasNext ? (
          <Link href={hrefFor(page + 1)} rel="next" className={linkClass}>
            다음
          </Link>
        ) : (
          <span aria-disabled="true" className={offClass}>
            다음
          </span>
        )}
      </div>
    </nav>
  );
}
