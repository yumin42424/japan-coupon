"use client";

import { useActionState, useRef, useEffect } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { createCoupon, type CouponFormState } from "./actions";

const initialState: CouponFormState = {};

type StoreOption = { id: string; name: string };

export function CouponForm({ stores }: { stores: StoreOption[] }) {
  const [state, formAction, pending] = useActionState(createCoupon, initialState);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!pending && !state.error) {
      formRef.current?.reset();
    }
  }, [pending, state.error]);

  return (
    <form ref={formRef} action={formAction} className="mt-3 flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-body font-medium">
        店舗
        <select
          name="storeId"
          required
          defaultValue=""
          className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
        >
          <option value="" disabled>
            -
          </option>
          {stores.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-body font-medium">
        クーポン名
        <input
          type="text"
          name="title"
          required
          placeholder="初回来店20%OFF"
          className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
        />
      </label>

      <label className="flex flex-col gap-1 text-body font-medium">
        割引内容
        <input
          type="text"
          name="discountInfo"
          placeholder="20% OFF"
          className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
        />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-body font-medium">
          正規価格（ウォン ₩）
          <input
            type="number"
            name="regularPrice"
            min={0}
            placeholder="10000"
            className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
          />
        </label>
        <label className="flex flex-col gap-1 text-body font-medium">
          クーポン価格（ウォン ₩）
          <input
            type="number"
            name="discountedPrice"
            min={0}
            placeholder="8000"
            className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
          />
        </label>
      </div>

      <label className="flex flex-col gap-1 text-body font-medium">
        利用条件
        <input
          type="text"
          name="usageCondition"
          placeholder="1名様1回限り"
          className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
        />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-body font-medium">
          開始日
          <input
            type="date"
            name="validFrom"
            required
            className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
          />
        </label>
        <label className="flex flex-col gap-1 text-body font-medium">
          終了日
          <input
            type="date"
            name="validTo"
            required
            className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
          />
        </label>
      </div>

      <label className="flex flex-col gap-1 text-body font-medium">
        割引率（%・任意）
        <input
          type="number"
          name="discountPercent"
          min={1}
          max={100}
          placeholder="例: 10 → 店頭でお会計金額を入れると10%割引を自動計算"
          className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
        />
        <span className="text-caption font-normal text-muted">
          「全メニュー10%OFF」のような割合の割引なら入力してください。店頭の使用処理で、お会計金額から割引額・お支払い金額を計算して記録します（店舗別の売上確認に使います）。
        </span>
      </label>

      <label className="flex flex-col gap-1 text-body font-medium">
        先着順の数量制限（任意）
        <input
          type="number"
          name="quantityLimit"
          min={1}
          placeholder="空欄なら無制限"
          className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
        />
      </label>

      <label className="flex flex-col gap-1 text-body font-medium">
        再利用間隔（日・任意）
        <input
          type="number"
          name="reusableAfterDays"
          min={1}
          placeholder="空欄なら一人一回のみ。例: 30 → 30日ごとに再GET可能"
          className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
        />
      </label>

      <label className="flex items-center gap-2 text-body font-medium">
        <input type="checkbox" name="memberOnly" defaultChecked />
        会員限定クーポン
      </label>

      <label className="flex items-start gap-2 text-body font-medium">
        <input type="checkbox" name="isActive" className="mt-1.5" />
        <span>
          登録と同時に掲載する
          <span className="block text-caption font-normal text-muted">
            チェックしない場合は非公開で登録されます。内容を確認してから、編集画面の「掲載を有効にする」で公開できます。店舗が非公開の間は、クーポンを掲載してもお客様には表示されません。
          </span>
        </span>
      </label>

      {state.saved && !pending && (
        <p className="flex items-center gap-1.5 text-body text-success" role="status">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {state.saved === "hidden"
            ? "非公開で登録しました。内容を確認したら、一覧の編集から公開してください。"
            : "登録して掲載しました。"}
        </p>
      )}

      {state.error && (
        <p className="flex items-center gap-1.5 text-body text-primary" role="alert">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="btn-glossy self-start rounded-lg px-4 py-2 text-body font-bold text-primary-foreground transition hover:brightness-105 disabled:opacity-50"
      >
        {pending ? "登録中..." : "登録する"}
      </button>
    </form>
  );
}
