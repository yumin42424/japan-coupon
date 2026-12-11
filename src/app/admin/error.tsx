"use client";

// 관리자 화면에서 예상하지 못한 오류가 났을 때. 오류 내용 자체는 화면에 드러내지 않는다.
export default function AdminError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="border border-border bg-card px-5 py-6">
      <h1 className="text-h3">화면을 불러오지 못했습니다</h1>
      <p className="mt-2 text-caption text-muted">
        일시적인 문제일 수 있습니다. 다시 시도해도 같은 화면이 나오면 잠시 뒤에 다시 접속해 주세요.
      </p>
      <button type="button" onClick={() => retry()} className="btn btn-outline btn-sm mt-4">
        다시 시도
      </button>
    </div>
  );
}
