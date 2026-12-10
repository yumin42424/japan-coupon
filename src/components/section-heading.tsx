import type { ReactNode } from "react";

// 섹션 머리 — 라틴 꼬리표(선택) + 명조 제목 + 오른쪽 링크, 아래에 진한 선 하나.
// tone="ink" 는 먹색 띠 위에서 쓴다.
export function SectionHeading({
  title,
  subtitle,
  eyebrow,
  tone = "paper",
  action,
}: {
  title: string;
  subtitle?: string;
  /** 제목 위의 라틴 꼬리표("Area" 등). 번역하지 않는 장식용 표기 */
  eyebrow?: string;
  tone?: "paper" | "ink";
  /** 見出しの右側に置くリンク（「すべて見る」など） */
  action?: ReactNode;
}) {
  const ink = tone === "ink";
  return (
    <div>
      <div className={`flex items-end justify-between gap-4 border-b pb-3 ${ink ? "border-on-ink/40" : "border-foreground"}`}>
        <div className="min-w-0">
          {eyebrow && <p className={`eyebrow mb-1.5 ${ink ? "text-on-ink-muted" : "text-primary"}`}>{eyebrow}</p>}
          <h2 className="text-h2">{title}</h2>
        </div>
        {action && <div className="shrink-0 whitespace-nowrap pb-0.5">{action}</div>}
      </div>
      {subtitle && <p className={`mt-3 text-body ${ink ? "text-on-ink-muted" : "text-muted"}`}>{subtitle}</p>}
    </div>
  );
}
