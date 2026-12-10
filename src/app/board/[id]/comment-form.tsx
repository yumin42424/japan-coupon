"use client";

import { useActionState, useEffect, useRef } from "react";
import { AlertCircle } from "lucide-react";
import { addComment, type CommentFormState } from "../actions";
import { useT } from "@/i18n/client";
import { MAX_COMMENT_LENGTH } from "@/lib/community-rules";

const initialState: CommentFormState = {};

export function CommentForm({ postId }: { postId: string }) {
  const t = useT();
  const [state, formAction, pending] = useActionState(addComment.bind(null, postId), initialState);
  const formRef = useRef<HTMLFormElement>(null);

  // 등록에 성공하면 입력란을 비운다(state.ok는 매번 바뀌는 값).
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state.ok]);

  return (
    <form ref={formRef} action={formAction} className="mt-3 flex flex-col gap-2">
      <label className="sr-only" htmlFor="comment-body">
        {t("コメント")}
      </label>
      <textarea
        id="comment-body"
        name="body"
        required
        maxLength={MAX_COMMENT_LENGTH}
        rows={3}
        placeholder={t("コメントを入力")}
        className="field"
      />
      {state.error && (
        <p className="flex items-center gap-1.5 text-caption text-primary" role="alert">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {t(state.error)}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="btn btn-primary btn-sm self-end"
      >
        {pending ? t("投稿中...") : t("コメントする")}
      </button>
    </form>
  );
}
