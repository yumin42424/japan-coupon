"use client";

import type { ReactNode } from "react";

// 삭제처럼 되돌릴 수 없는 폼 제출 버튼 — 누르면 먼저 확인 창을 띄우고, 취소하면 제출하지 않는다.
export function ConfirmSubmit({
  message,
  ariaLabel,
  className,
  children,
}: {
  message: string;
  ariaLabel?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      aria-label={ariaLabel}
      className={className}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
