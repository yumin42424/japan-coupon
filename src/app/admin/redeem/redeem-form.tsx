"use client";

import { useActionState, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { CheckCircle2, AlertCircle, Search, TicketCheck } from "lucide-react";
import type { RedeemState } from "./actions";
import { QrScanner } from "@/components/qr-scanner";
import { useT } from "@/i18n/client";
import { extractCouponCode } from "@/lib/coupon-code";
import { computeRedemptionAmounts } from "@/lib/redemption";
import { AmountTable } from "@/components/amount-table";

const initialState: RedeemState = { step: "input" };

// 관리자 화면과 매장 직원 화면이 같은 폼을 쓴다. 어떤 처리 함수를 부를지는 서버 컴포넌트(page)가 정해서 넘겨준다.
export function RedeemForm({
  action,
  resetHref,
}: {
  action: (prevState: RedeemState, formData: FormData) => Promise<RedeemState>;
  resetHref: string;
}) {
  const t = useT();
  const [state, formAction, pending] = useActionState(action, initialState);
  const [code, setCode] = useState("");
  const [bill, setBill] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  // QR을 읽으면 바로 조회한다. 조회되면 결제 금액을 넣고 확정하는 화면으로 넘어간다(매장 매출 기록용).
  const handleScan = (value: string) => {
    flushSync(() => setCode(extractCouponCode(value)));
    formRef.current?.requestSubmit();
  };

  if (state.step === "done") {
    return (
      <div className="rounded-2xl border border-success/40 bg-success/10 p-6 text-center">
        <CheckCircle2 className="mx-auto h-8 w-8 text-success" />
        <p className="mt-2 text-h3 text-success">
          {t("使用処理が完了しました")}
        </p>
        {state.couponTitle && (
          <div className="mt-3 rounded-lg bg-card px-4 py-3 text-left">
            <p className="text-caption text-muted">{state.storeName}</p>
            <p className="text-body font-bold text-primary">{state.couponTitle}</p>
            <p className="mt-1 text-body">
              <span className="text-muted">{t("会員:")} </span>
              {state.nickname}
            </p>
          </div>
        )}
        {typeof state.billAmount === "number" && typeof state.paidAmount === "number" && (
          <AmountTable
            bill={state.billAmount}
            discount={state.discountAmount ?? 0}
            paid={state.paidAmount}
            percent={state.discountPercent ?? null}
          />
        )}
        {!!state.pointsAwarded && (
          <p className="mt-1 text-body text-muted">
            {t("{points}ポイントが付与されました。", { points: state.pointsAwarded })}
          </p>
        )}
        <a
          href={resetHref}
          className="mt-3 inline-block text-body text-primary underline underline-offset-4"
        >
          {t("別のクーポンを処理する")}
        </a>
      </div>
    );
  }

  if (state.step === "found") {
    const preview = computeRedemptionAmounts(bill, state.discountPercent);
    return (
      <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
        <p className="text-caption text-muted">{state.storeName}</p>
        <p className="text-h3 text-primary">{state.couponTitle}</p>
        <p className="mt-2 text-body">
          <span className="text-muted">
            {t("会員:")}{" "}
          </span>
          {state.nickname}
        </p>
        <form action={formAction} className="mt-4 flex flex-col gap-3">
          <input type="hidden" name="confirm" value="true" />
          <input type="hidden" name="issueEventId" value={state.issueEventId} />
          <label className="flex flex-col gap-1.5 text-body font-medium">
            {t("お会計金額（割引前・ウォン）")}
            <input
              type="text"
              name="bill"
              inputMode="numeric"
              autoComplete="off"
              autoFocus
              value={bill}
              onChange={(e) => setBill(e.target.value)}
              placeholder="50000"
              className="rounded-lg border border-border bg-background px-3.5 py-2.5 text-h3 font-bold outline-none focus:border-primary"
            />
          </label>
          <p className="text-caption text-muted">
            {state.discountPercent
              ? t("このクーポンの割引率: {percent}%", { percent: state.discountPercent })
              : t("金額の入力は任意です（このクーポンには割引率が設定されていません）。")}
          </p>
          {preview.ok && preview.amounts && (
            <AmountTable
              bill={preview.amounts.bill}
              discount={preview.amounts.discount}
              paid={preview.amounts.paid}
              percent={state.discountPercent ?? null}
            />
          )}
          {state.amountError && (
            <p className="flex items-center gap-1.5 text-body text-primary" role="alert">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {state.amountError === "amount_required"
                ? t("お会計金額を入力してください。")
                : t("金額は1以上の数字で入力してください。")}
            </p>
          )}
          <button
            type="submit"
            disabled={pending}
            className="btn-glossy flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-body font-bold text-primary-foreground transition hover:brightness-105 disabled:opacity-50"
          >
            <TicketCheck className="h-4 w-4" />
            {t("使用処理する")}
          </button>
        </form>
      </div>
    );
  }

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-3">
      <input
        type="text"
        name="code"
        required
        value={code}
        onChange={(e) => {
          setCode(e.target.value);
        }}
        placeholder={t("クーポンコード")}
        className="rounded-lg border border-border bg-card px-3.5 py-2.5 font-mono text-body outline-none focus:border-primary"
      />

      {state.step === "used" && (
        <p className="flex items-center gap-1.5 text-body text-primary">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {t("既に使用済みのクーポンです。")}
        </p>
      )}
      {state.step === "invalid" && (
        <p className="flex items-center gap-1.5 text-body text-primary">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {t("コードが見つかりません。")}
        </p>
      )}
      {state.step === "expired" && (
        <p className="flex items-center gap-1.5 text-body text-primary">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {t("このクーポンは有効期限が終了しています。")}
        </p>
      )}
      {state.step === "not_started" && (
        <p className="flex items-center gap-1.5 text-body text-primary">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {t("このクーポンは{date}から利用できます。", { date: state.validFrom ?? "" })}
        </p>
      )}
      {state.step === "forbidden" && (
        <p className="flex items-center gap-1.5 text-body text-primary">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {t("このクーポンは、あなたが担当する店舗のものではありません。")}
        </p>
      )}
      {state.step === "own" && (
        <p className="flex items-center gap-1.5 text-body text-primary">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {t("ご自身に発行されたクーポンは処理できません。")}
        </p>
      )}
      {state.step === "unavailable" && (
        <p className="flex items-center gap-1.5 text-body text-primary">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {t("このクーポンまたは店舗は現在停止中です。")}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending}
          className="btn-glossy flex items-center justify-center gap-2 self-start rounded-lg px-5 py-2.5 text-body font-bold text-primary-foreground transition hover:brightness-105 disabled:opacity-50"
        >
          <Search className="h-4 w-4" />
          {t("検索")}
        </button>
        <QrScanner onScan={handleScan} />
      </div>
    </form>
  );
}

