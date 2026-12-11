// 관리자 표. 표가 화면보다 넓으면 표를 감싼 상자 안에서만 가로로 움직이고, 페이지 자체는 옆으로 밀리지 않는다.
export function TableWrap({
  children,
  minWidth = "40rem",
  label,
}: {
  children: React.ReactNode;
  minWidth?: string;
  label?: string;
}) {
  return (
    <div className="max-w-full overflow-x-auto border border-border bg-card">
      <table aria-label={label} className="w-full border-collapse text-left text-caption" style={{ minWidth }}>
        {children}
      </table>
    </div>
  );
}

type CellProps = {
  children?: React.ReactNode;
  align?: "left" | "right";
  className?: string;
};

export function Th({ children, align = "left", className = "" }: CellProps) {
  return (
    <th
      scope="col"
      className={`whitespace-nowrap border-b border-rule bg-background-alt px-3 py-2 text-label font-bold text-muted ${
        align === "right" ? "text-right" : "text-left"
      } ${className}`}
    >
      {children}
    </th>
  );
}

export function Td({ children, align = "left", className = "" }: CellProps) {
  return (
    <td className={`border-b border-border px-3 py-2.5 align-top ${align === "right" ? "text-right" : "text-left"} ${className}`}>
      {children}
    </td>
  );
}

// 숫자 칸(오른쪽 정렬, 자릿수 맞춤). .num 은 굵은 글씨라서 표 안에서는 보통 굵기로 낮추고, 합계처럼 강조할 칸만 strong 을 준다.
export function NumTd({
  children,
  strong = false,
  className = "",
}: {
  children?: React.ReactNode;
  strong?: boolean;
  className?: string;
}) {
  return (
    <td className={`num border-b border-border px-3 py-2.5 text-right align-top ${strong ? "" : "font-normal!"} ${className}`}>
      {children}
    </td>
  );
}

export function EmptyRow({ colSpan, children }: { colSpan: number; children: React.ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-3 py-8 text-center text-caption text-muted">
        {children}
      </td>
    </tr>
  );
}

// 행 끝의 "수정 · 삭제" 묶음
export function RowActions({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center justify-end gap-3 whitespace-nowrap">{children}</div>;
}

export const rowLinkClass = "text-caption font-medium text-foreground underline underline-offset-4 hover:text-primary";
