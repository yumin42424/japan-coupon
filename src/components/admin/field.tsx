// 입력 폼의 한 칸: 이름표(필수 표시) + 입력 요소 + 도움말 + 오류 문구.
// 입력 요소에는 id 를 htmlFor 와 같게 주고, 오류가 있으면 aria-invalid 와 aria-describedby={`${htmlFor}-error`} 를 준다.
export function Field({
  label,
  htmlFor,
  required = false,
  hint,
  error,
  className = "",
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  hint?: React.ReactNode;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <label htmlFor={htmlFor} className="field-label">
        {label}
        {required && (
          <>
            <span aria-hidden="true" className="ml-0.5 text-primary">
              *
            </span>
            <span className="sr-only"> (필수)</span>
          </>
        )}
      </label>
      {children}
      {error && (
        <p id={`${htmlFor}-error`} className="text-caption font-medium text-primary">
          {error}
        </p>
      )}
      {hint && <p className="text-label text-muted">{hint}</p>}
    </div>
  );
}

// 체크박스 한 줄(이름 + 설명)
export function CheckField({
  name,
  label,
  hint,
  defaultChecked,
}: {
  name: string;
  label: string;
  hint?: React.ReactNode;
  defaultChecked?: boolean;
}) {
  return (
    <label className="flex items-start gap-2.5 text-body">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-1.5 h-4 w-4 shrink-0 accent-[var(--ink)]" />
      <span className="min-w-0">
        <span className="font-bold">{label}</span>
        {hint && <span className="mt-0.5 block text-label text-muted">{hint}</span>}
      </span>
    </label>
  );
}

// 폼 아래쪽의 필수 표시 설명
export function RequiredNote() {
  return (
    <p className="text-label text-muted">
      <span aria-hidden="true" className="text-primary">
        *
      </span>{" "}
      표시는 필수 항목입니다.
    </p>
  );
}
