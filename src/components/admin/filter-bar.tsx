import Form from "next/form";
import Link from "next/link";

export type FilterSelect = {
  name: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
};

// 목록 위의 검색·필터 줄. GET 폼이라서 조건이 주소(?q=...&status=...)에 남고, 새로 고치거나 주소를 공유해도 같은 목록이 나온다.
// 조건을 바꾸면 1페이지부터 다시 보게 되도록 page 값은 폼에 넣지 않는다.
export function FilterBar({
  action,
  q,
  searchLabel = "검색",
  searchPlaceholder,
  selects = [],
  resetHref,
  showSearch = true,
}: {
  action: string;
  q?: string;
  searchLabel?: string;
  searchPlaceholder?: string;
  selects?: FilterSelect[];
  resetHref: string;
  showSearch?: boolean;
}) {
  // 입력칸은 처음 그릴 때의 값만 받는다. 주소의 조건이 바뀌면(초기화, 뒤로 가기) 폼을 새로 그려 화면의 값도 맞춘다.
  const formKey = [q ?? "", ...selects.map((s) => `${s.name}=${s.value}`)].join("&");

  return (
    <Form
      key={formKey}
      action={action}
      className="flex flex-wrap items-end gap-x-3 gap-y-2 border border-border bg-card px-3 py-3"
    >
      {showSearch && (
        <label className="flex min-w-[12rem] flex-[2] flex-col gap-1">
          <span className="text-label font-bold text-muted">{searchLabel}</span>
          <input
            type="search"
            name="q"
            defaultValue={q ?? ""}
            maxLength={60}
            placeholder={searchPlaceholder}
            className="field min-h-11 py-2"
          />
        </label>
      )}
      {selects.map((s) => (
        <label key={s.name} className="flex min-w-[8.5rem] flex-1 flex-col gap-1">
          <span className="text-label font-bold text-muted">{s.label}</span>
          <select name={s.name} defaultValue={s.value} className="field min-h-11 py-2">
            {s.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      ))}
      <div className="flex items-center gap-3">
        <button type="submit" className="btn btn-ink">
          적용
        </button>
        <Link href={resetHref} className="text-caption text-muted underline underline-offset-4 hover:text-foreground">
          초기화
        </Link>
      </div>
    </Form>
  );
}
