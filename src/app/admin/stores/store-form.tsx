"use client";

import { useActionState, useRef, useEffect } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { createStore, type StoreFormState } from "./actions";
import { CATEGORIES, AREAS } from "@/lib/taxonomy";

const initialState: StoreFormState = {};

export function StoreForm() {
  const [state, formAction, pending] = useActionState(createStore, initialState);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!pending && !state.error) {
      formRef.current?.reset();
    }
  }, [pending, state.error]);

  return (
    <form ref={formRef} action={formAction} className="mt-3 flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-body font-medium">
        店舗名
        <input
          type="text"
          name="name"
          required
          className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
        />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-body font-medium">
          カテゴリ
          <select
            name="category"
            required
            defaultValue=""
            className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
          >
            <option value="" disabled>
              -
            </option>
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
            defaultValue=""
            className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
          >
            <option value="" disabled>
              -
            </option>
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
          placeholder="ソウル特別市中区明洞…"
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
            placeholder="126.9834"
            className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
          />
        </label>
      </div>
      <p className="-mt-2 text-caption text-muted">
        Googleマップで店舗を検索→右クリックで座標をコピーできます。
      </p>

      <label className="flex flex-col gap-1 text-body font-medium">
        営業時間
        <input
          type="text"
          name="businessHours"
          placeholder="10:00〜20:00"
          className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
        />
      </label>

      <label className="flex flex-col gap-1 text-body font-medium">
        予約方法
        <input
          type="text"
          name="reservationInfo"
          placeholder="LINE公式アカウントから予約"
          className="rounded-lg border border-border bg-background px-3 py-2 font-normal outline-none focus:border-primary"
        />
      </label>

      <label className="flex items-center gap-2 text-body font-medium">
        <input type="checkbox" name="lineAvailable" />
        日本語対応可能
      </label>

      <label className="flex items-center gap-2 text-body font-medium">
        <input type="checkbox" name="popularWithJapanese" />
        日本人に人気の店舗
      </label>

      <label className="flex items-start gap-2 text-body font-medium">
        <input type="checkbox" name="isActive" className="mt-1.5" />
        <span>
          登録と同時に掲載する
          <span className="block text-caption font-normal text-muted">
            チェックしない場合は非公開で登録されます。内容を確認してから、編集画面の「掲載を有効にする」で公開できます。公開した時点で、このエリアに関心のある会員（LINE通知に同意した方）へお知らせが届きます。
          </span>
        </span>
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
