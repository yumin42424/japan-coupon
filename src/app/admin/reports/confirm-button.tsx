"use client";

import { useFormStatus } from "react-dom";

function ActionSubmit({ label, danger }: { label: string; danger: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className={`text-caption font-medium underline-offset-4 hover:underline disabled:opacity-50 ${
        danger ? "text-primary" : "text-foreground underline"
      }`}
    >
      {pending ? "처리 중" : label}
    </button>
  );
}

// 신고 처리 버튼. message 가 있으면 한 번 클릭으로 바로 처리되지 않게 확인 창을 띄운다(글·댓글 삭제).
// 처리 중에는 다시 눌리지 않게 막는다.
export function ConfirmButtonForm({
  action,
  message,
  label,
  danger = false,
}: {
  action: () => void | Promise<void>;
  message?: string;
  label: string;
  danger?: boolean;
}) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (message && !window.confirm(message)) e.preventDefault();
      }}
    >
      <ActionSubmit label={label} danger={danger} />
    </form>
  );
}
