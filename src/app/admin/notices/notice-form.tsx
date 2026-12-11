"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { Field, RequiredNote } from "@/components/admin/field";
import { Notice } from "@/components/admin/notice";
import { useKeepForm } from "@/components/admin/use-keep-form";
import { createNotice, updateNotice, type NoticeFormState } from "./actions";

const initialState: NoticeFormState = {};

// 공지 등록·수정 폼. notice 가 있으면 수정(저장 뒤 서버가 목록으로 보낸다), 없으면 등록(성공하면 칸을 비우고 안내를 띄운다).
export function NoticeForm({ notice }: { notice?: { id: string; title: string; body: string } }) {
  const action = notice ? updateNotice.bind(null, notice.id) : createNotice;
  const { state, pending, formProps } = useKeepForm(action, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  const invalid = (name: string) =>
    state.field === name ? { "aria-invalid": true as const, "aria-describedby": `${name}-error` } : {};

  useEffect(() => {
    if (state.saved) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} {...formProps} className="flex max-w-3xl flex-col gap-5">
      <Field label="제목" htmlFor="title" required hint="100자 이내" error={state.field === "title" ? state.error : undefined}>
        <input
          id="title"
          type="text"
          name="title"
          required
          maxLength={100}
          defaultValue={notice?.title ?? ""}
          className="field"
          {...invalid("title")}
        />
      </Field>

      <Field label="본문" htmlFor="body" required hint="5000자 이내" error={state.field === "body" ? state.error : undefined}>
        <textarea
          id="body"
          name="body"
          required
          rows={notice ? 12 : 8}
          maxLength={5000}
          defaultValue={notice?.body ?? ""}
          className="field"
          {...invalid("body")}
        />
      </Field>

      {state.error && <Notice tone="error">{state.error}</Notice>}
      {/* 성공 안내도 오류와 같이 누른 버튼 바로 위에 둔다(폼 맨 위에 두면 긴 폼에서는 화면 밖이다). */}
      {state.saved && !pending && (
        <Notice tone="success">
          공지를 등록했습니다.{" "}
          <Link href="/admin/notices" className="underline underline-offset-4">
            공지 목록 보기
          </Link>
        </Notice>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
        <button type="submit" disabled={pending} aria-busy={pending} className="btn btn-primary">
          {pending ? (notice ? "저장 중…" : "등록 중…") : notice ? "저장" : "공지 등록"}
        </button>
        <Link href="/admin/notices" className="btn btn-quiet">
          {notice ? "취소" : "목록으로"}
        </Link>
        <RequiredNote />
      </div>
    </form>
  );
}
