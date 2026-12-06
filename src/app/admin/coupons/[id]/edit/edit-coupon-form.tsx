"use client";

import { useActionState } from "react";
import { AlertCircle } from "lucide-react";
import { updateCoupon, type CouponFormState } from "../../actions";

const initialState: CouponFormState = {};

type StoreOption = { id: string; name: string };
type Coupon = {
  id: string;
  store_id: string;
  title: string;
  discount_info: string | null;
  valid_from: string;
  valid_to: string;
  member_only: boolean;
  is_active: boolean;
  usage_condition: string | null;
  regular_price: number | null;
  discounted_price: number | null;
  quantity_limit: number | null;
  reusable_after_days: number | null;
  discount_percent?: number | null;
};

export function EditCouponForm({ coupon, stores }: { coupon: Coupon; stores: StoreOption[] }) {
  const updateWithId = updateCoupon.bind(null, coupon.id);
  const [state, formAction, pending] = useActionState(updateWithId, initialState);

  return (
    <form action={formAction} className="mt-3 flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-body font-medium">
        店舗
        <select
          name="storeId"
          required
          defaultValue={coupon.store_id}
          className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
        >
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
          defaultValue={coupon.title}
          className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
        />
      </label>

      <label className="flex flex-col gap-1 text-body font-medium">
        割引内容
        <input
          type="text"
          name="discountInfo"
          defaultValue={coupon.discount_info ?? ""}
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
            defaultValue={coupon.regular_price ?? ""}
            className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
          />
        </label>
        <label className="flex flex-col gap-1 text-body font-medium">
          クーポン価格（ウォン ₩）
          <input
            type="number"
            name="discountedPrice"
            min={0}
            defaultValue={coupon.discounted_price ?? ""}
            className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
          />
        </label>
      </div>

      <label className="flex flex-col gap-1 text-body font-medium">
        利用条件
        <input
          type="text"
          name="usageCondition"
          defaultValue={coupon.usage_condition ?? ""}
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
            defaultValue={coupon.valid_from}
            className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
          />
        </label>
        <label className="flex flex-col gap-1 text-body font-medium">
          終了日
          <input
            type="date"
            name="validTo"
            required
            defaultValue={coupon.valid_to}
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
          defaultValue={coupon.discount_percent ?? ""}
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
          defaultValue={coupon.quantity_limit ?? ""}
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
          defaultValue={coupon.reusable_after_days ?? ""}
          placeholder="空欄なら一人一回のみ。例: 30 → 30日ごとに再GET可能"
          className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
        />
      </label>

      <label className="flex items-center gap-2 text-body font-medium">
        <input type="checkbox" name="memberOnly" defaultChecked={coupon.member_only} />
        会員限定クーポン
      </label>

      <label className="flex items-center gap-2 text-body font-medium">
        <input type="checkbox" name="isActive" defaultChecked={coupon.is_active} />
        掲載を有効にする（オフにすると一時停止し非公開になります）
      </label>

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
        {pending ? "更新中..." : "更新する"}
      </button>
    </form>
  );
}
