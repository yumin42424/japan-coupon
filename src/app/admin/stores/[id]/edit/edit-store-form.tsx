"use client";

import { useActionState } from "react";
import { AlertCircle } from "lucide-react";
import { updateStore, type StoreFormState } from "../../actions";
import { CATEGORIES, AREAS } from "@/lib/taxonomy";

const initialState: StoreFormState = {};

type Store = {
  id: string;
  name: string;
  category: string;
  area: string;
  line_available: boolean;
  popular_with_japanese: boolean;
  is_active: boolean;
  address: string | null;
  business_hours: string | null;
  reservation_info: string | null;
  latitude: number | null;
  longitude: number | null;
};

export function EditStoreForm({ store }: { store: Store }) {
  const updateWithId = updateStore.bind(null, store.id);
  const [state, formAction, pending] = useActionState(updateWithId, initialState);

  return (
    <form action={formAction} className="mt-3 flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-body font-medium">
        店舗名
        <input
          type="text"
          name="name"
          required
          defaultValue={store.name}
          className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
        />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-body font-medium">
          カテゴリ
          <select
            name="category"
            required
            defaultValue={store.category}
            className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.ja}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-body font-medium">
          エリア
          <select
            name="area"
            required
            defaultValue={store.area}
            className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
          >
            {AREAS.map((a) => (
              <option key={a.value} value={a.value}>
                {a.ja}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="flex flex-col gap-1 text-body font-medium">
        住所
        <input
          type="text"
          name="address"
          defaultValue={store.address ?? ""}
          className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
        />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-body font-medium">
          緯度
          <input
            type="number"
            step="any"
            name="latitude"
            defaultValue={store.latitude ?? ""}
            placeholder="37.5636"
            className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
          />
        </label>

        <label className="flex flex-col gap-1 text-body font-medium">
          経度
          <input
            type="number"
            step="any"
            name="longitude"
            defaultValue={store.longitude ?? ""}
            placeholder="126.9834"
            className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
          />
        </label>
      </div>

      <label className="flex flex-col gap-1 text-body font-medium">
        営業時間
        <input
          type="text"
          name="businessHours"
          defaultValue={store.business_hours ?? ""}
          className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
        />
      </label>

      <label className="flex flex-col gap-1 text-body font-medium">
        予約方法
        <input
          type="text"
          name="reservationInfo"
          defaultValue={store.reservation_info ?? ""}
          className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
        />
      </label>

      <label className="flex items-center gap-2 text-body font-medium">
        <input type="checkbox" name="lineAvailable" defaultChecked={store.line_available} />
        日本語対応可能
      </label>

      <label className="flex items-center gap-2 text-body font-medium">
        <input
          type="checkbox"
          name="popularWithJapanese"
          defaultChecked={store.popular_with_japanese}
        />
        日本人に人気の店舗
      </label>

      <label className="flex items-center gap-2 text-body font-medium">
        <input type="checkbox" name="isActive" defaultChecked={store.is_active} />
        掲載を有効にする（オフにすると一時停止し、この店舗のクーポンは非公開になります）
      </label>

      <label className="flex items-start gap-2 text-body font-medium">
        <input type="checkbox" name="skipNotice" className="mt-1.5" />
        <span>
          公開時にLINE通知を送らない
          <span className="block text-caption font-normal text-muted">
            テスト用の店舗や、情報を直して再公開するときなど、関心エリアの会員への「新しいお店」通知を送りたくない場合にチェックします。
          </span>
        </span>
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
