import Link from "next/link";

// 관리자 화면 머리말: 제목, 한 줄 설명, 오른쪽의 주요 동작(등록 버튼 등).
export function PageHeader({
  title,
  description,
  actions,
  back,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <header className="border-b border-rule pb-4">
      {back && (
        <Link href={back.href} className="text-caption text-muted underline-offset-4 hover:text-foreground hover:underline">
          &larr; {back.label}
        </Link>
      )}
      <div className={`flex flex-wrap items-end justify-between gap-x-6 gap-y-3 ${back ? "mt-2" : ""}`}>
        <div className="min-w-0">
          <h1 className="text-h2">{title}</h1>
          {description && <p className="mt-1 max-w-3xl text-caption text-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

// 화면 안의 구역 제목. 아래에 가는 선을 긋고, 오른쪽에 보조 링크나 건수를 둘 수 있다.
export function SectionHeading({ title, aside }: { title: string; aside?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border pb-2">
      <h2 className="text-h3">{title}</h2>
      {aside && <div className="text-caption text-muted">{aside}</div>}
    </div>
  );
}
