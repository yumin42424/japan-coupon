"use client";

import { useFormStatus } from "react-dom";

function DeleteSubmit({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className="text-caption font-medium text-primary underline-offset-4 hover:underline disabled:opacity-50"
    >
      {pending ? pendingLabel : label}
    </button>
  );
}

// 관리자 화면의 삭제 버튼 공통 — 한 번 클릭으로 바로 지워지지 않도록 확인 창을 띄운다.
// 아이콘 대신 글자("삭제")로 보여 주고, 처리 중에는 다시 눌리지 않게 막는다.
export function ConfirmDeleteForm({
  action,
  message,
  label = "삭제",
  pendingLabel = "처리 중",
}: {
  action: () => void | Promise<void>;
  message: string;
  label?: string;
  pendingLabel?: string;
}) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      <DeleteSubmit label={label} pendingLabel={pendingLabel} />
    </form>
  );
}
