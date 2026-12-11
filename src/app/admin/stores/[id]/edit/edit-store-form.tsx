"use client";

import Link from "next/link";
import { RequiredNote } from "@/components/admin/field";
import { Notice } from "@/components/admin/notice";
import { useKeepForm } from "@/components/admin/use-keep-form";
import { updateStore, type StoreFormState } from "../../actions";
import { StoreFields, type StoreValues } from "../../store-fields";

const initialState: StoreFormState = {};

// 저장에 성공하면 서버가 매장 목록으로 보내고, 목록 위에 "저장했습니다" 안내가 나온다.
export function EditStoreForm({ store }: { store: StoreValues & { id: string } }) {
  const updateWithId = updateStore.bind(null, store.id);
  const { state, pending, formProps } = useKeepForm(updateWithId, initialState);

  return (
    <form {...formProps} className="flex max-w-3xl flex-col gap-5">
      <StoreFields store={store} error={state.error} errorField={state.field} />

      {state.error && <Notice tone="error">{state.error}</Notice>}

      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
        <button type="submit" disabled={pending} aria-busy={pending} className="btn btn-primary">
          {pending ? "저장 중…" : "저장"}
        </button>
        <Link href="/admin/stores" className="btn btn-quiet">
          취소
        </Link>
        <RequiredNote />
      </div>
    </form>
  );
}
