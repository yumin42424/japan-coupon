import Link from "next/link";

// 숫자 요약 한 줄. 칸마다 따로 떠 있는 카드가 아니라, 한 테두리 안을 가는 선으로 나눈 표처럼 그린다.
export function StatGroup({
  label,
  columns = 4,
  children,
}: {
  label: string;
  columns?: 2 | 3 | 4 | 6;
  children: React.ReactNode;
}) {
  const grid =
    columns === 6
      ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"
      : columns === 3
        ? "grid-cols-2 sm:grid-cols-3"
        : columns === 2
          ? "grid-cols-2"
          : "grid-cols-2 lg:grid-cols-4";
  return (
    <section>
      <h2 className="text-label font-bold text-muted">{label}</h2>
      <dl className={`mt-1.5 grid border-l border-t border-border bg-card ${grid}`}>{children}</dl>
    </section>
  );
}

// value 가 null 이면 "읽지 못함"으로 표시한다(0 으로 보이지 않게).
export function StatTile({
  label,
  value,
  hint,
  href,
}: {
  label: string;
  value: number | string | null;
  hint?: React.ReactNode;
  href?: string;
}) {
  const shown = value === null ? "—" : typeof value === "number" ? value.toLocaleString("ko-KR") : value;
  return (
    <div className="min-w-0 border-b border-r border-border px-4 py-3">
      <dt className="text-label text-muted">
        {href ? (
          <Link href={href} className="underline-offset-4 hover:text-foreground hover:underline">
            {label}
          </Link>
        ) : (
          label
        )}
      </dt>
      <dd className={`num mt-1 text-[1.5rem] leading-tight ${value === null ? "text-muted" : ""}`}>{shown}</dd>
      {value === null ? (
        <dd className="mt-1 text-label text-primary">읽지 못했습니다</dd>
      ) : (
        hint && <dd className="mt-1 text-label text-muted">{hint}</dd>
      )}
    </div>
  );
}
