"use client";

import { useActionState, useState } from "react";
import { Flag } from "lucide-react";
import { reportContent, type ReportState } from "../actions";
import { REPORT_REASONS, MAX_REPORT_DETAIL } from "@/lib/community-rules";
import { useT } from "@/i18n/client";

const initialState: ReportState = {};

// 「通報」: 누르면 사유를 고르는 작은 폼이 열린다. 이미 신고한 대상이면 「通報済み」만 보여 준다.
export function ReportButton({ targetType, targetId, reported }: { targetType: "post" | "comment"; targetId: string; reported: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(reportContent.bind(null, targetType, targetId), initialState);

  if (reported || state.ok) {
    return <span className="text-label text-muted">{state.ok ? t("通報しました。運営が確認します。") : t("通報済み")}</span>;
  }
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1 text-label text-muted transition hover:text-primary">
        <Flag className="h-3 w-3" aria-hidden="true" />
        {t("通報")}
      </button>
    );
  }
  return (
    <form action={formAction} className="mt-2 flex w-full flex-col gap-2 rounded-lg border border-border bg-background p-3 text-caption">
      <p className="font-bold">{t("通報の理由")}</p>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {REPORT_REASONS.map((r, i) => (
          <label key={r.value} className="flex items-center gap-1">
            <input type="radio" name="reason" value={r.value} defaultChecked={i === 0} />
            {t(r.ja)}
          </label>
        ))}
      </div>
      <textarea
        name="detail"
        rows={2}
        maxLength={MAX_REPORT_DETAIL}
        placeholder={t("詳しい内容（任意）")}
        className="rounded-lg border border-border bg-card px-2.5 py-1.5 outline-none focus:border-primary"
      />
      {state.error && (
        <p className="text-primary" role="alert">
          {t(state.error)}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className="rounded-lg bg-primary px-3 py-1.5 font-bold text-primary-foreground disabled:opacity-50">
          {t("通報する")}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-border px-3 py-1.5">
          {t("キャンセル")}
        </button>
      </div>
    </form>
  );
}
