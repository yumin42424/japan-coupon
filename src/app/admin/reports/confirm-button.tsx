"use client";

// 신고 처리의 「삭제」 버튼 — 한 번 클릭으로 바로 지워지지 않게 확인 창을 띄운다.
export function ConfirmButtonForm({ action, message, label }: { action: () => void | Promise<void>; message: string; label: string }) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      <button type="submit" className="rounded-lg bg-primary px-3 py-1.5 text-caption font-bold text-primary-foreground transition hover:brightness-105">
        {label}
      </button>
    </form>
  );
}
