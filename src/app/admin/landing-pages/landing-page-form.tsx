"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { Field, RequiredNote } from "@/components/admin/field";
import { Notice } from "@/components/admin/notice";
import { useKeepForm } from "@/components/admin/use-keep-form";
import { CATEGORIES, AREAS } from "@/lib/taxonomy";
import { createLandingPage, type LandingPageFormState } from "./actions";

const initialState: LandingPageFormState = {};

export function LandingPageForm() {
  const { state, pending, formProps } = useKeepForm(createLandingPage, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  const errorOf = (name: string) => (state.field === name ? state.error : undefined);
  const invalid = (name: string) =>
    state.field === name ? { "aria-invalid": true as const, "aria-describedby": `${name}-error` } : {};

  // 등록에 성공했을 때만 입력칸을 비운다(오류일 때는 쓴 내용을 그대로 둔다).
  useEffect(() => {
    if (state.saved) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} {...formProps} className="flex max-w-3xl flex-col gap-5">
      <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
        <Field
          label="주소 이름 (slug)"
          htmlFor="slug"
          required
          error={errorOf("slug")}
          hint="영문 소문자, 숫자, 하이픈(-)만 쓸 수 있습니다. 페이지 주소는 /lp/주소이름 이 됩니다."
          className="sm:col-span-2"
        >
          <input
            id="slug"
            type="text"
            name="slug"
            required
            placeholder="myeongdong-beauty"
            pattern="[a-z0-9\-]+"
            autoCapitalize="none"
            autoComplete="off"
            className="field font-mono"
            {...invalid("slug")}
          />
        </Field>

        <Field
          label="utm_source"
          htmlFor="utmSource"
          hint="이 페이지에서 가입한 회원의 유입 경로로 기록됩니다. 영문, 숫자, 밑줄(_), 하이픈(-) 40자 이내로 쓰세요. 다른 글자가 섞이면 유입 경로로 기록되지 않습니다."
        >
          <input id="utmSource" type="text" name="utmSource" placeholder="instagram" autoComplete="off" className="field font-mono" />
        </Field>
        <Field label="utm_campaign" htmlFor="utmCampaign" hint="캠페인을 구분하기 위한 메모입니다.">
          <input id="utmCampaign" type="text" name="utmCampaign" placeholder="2026-autumn" autoComplete="off" className="field font-mono" />
        </Field>

        <Field label="대상 업종" htmlFor="targetCategory" error={errorOf("targetCategory")}>
          <select id="targetCategory" name="targetCategory" defaultValue="" className="field" {...invalid("targetCategory")}>
            <option value="">전체 업종</option>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.ko}
              </option>
            ))}
          </select>
        </Field>
        <Field label="대상 지역" htmlFor="targetArea" error={errorOf("targetArea")}>
          <select id="targetArea" name="targetArea" defaultValue="" className="field" {...invalid("targetArea")}>
            <option value="">전체 지역</option>
            {AREAS.map((a) => (
              <option key={a.value} value={a.value}>
                {a.ko}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {state.error && <Notice tone="error">{state.error}</Notice>}
      {/* 성공 안내도 오류와 같이 누른 버튼 바로 위에 둔다(폼 맨 위에 두면 긴 폼에서는 화면 밖이다). */}
      {state.saved && !pending && (
        <Notice tone="success">
          랜딩 페이지 <span className="font-mono">/lp/{state.saved}</span> 를 만들었습니다.{" "}
          <Link href="/admin/landing-pages" className="underline underline-offset-4">
            목록 보기
          </Link>
        </Notice>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
        <button type="submit" disabled={pending} aria-busy={pending} className="btn btn-primary">
          {pending ? "등록 중…" : "랜딩 페이지 등록"}
        </button>
        <Link href="/admin/landing-pages" className="btn btn-quiet">
          목록으로
        </Link>
        <RequiredNote />
      </div>
    </form>
  );
}
