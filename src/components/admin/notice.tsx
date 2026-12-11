// 한 줄 안내(저장 완료, 오류, 참고). 색을 칠한 상자 대신 왼쪽 굵은 선으로 구분한다.
export type NoticeTone = "success" | "error" | "info";

const TONE_CLASS: Record<NoticeTone, string> = {
  success: "border-l-success text-success",
  error: "border-l-primary text-primary",
  info: "border-l-foreground text-foreground",
};

export function Notice({
  tone = "info",
  children,
  className = "",
}: {
  tone?: NoticeTone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`border border-l-[3px] border-border bg-card px-3 py-2 text-caption font-medium ${TONE_CLASS[tone]} ${className}`}
    >
      {children}
    </p>
  );
}
