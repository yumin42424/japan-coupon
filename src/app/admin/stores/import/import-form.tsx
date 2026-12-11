"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { SectionHeading } from "@/components/admin/page-header";
import { Notice } from "@/components/admin/notice";
import { TableWrap, Td, Th } from "@/components/admin/data-table";
import { runImport, type ImportState } from "./actions";
import { CATEGORIES, AREAS } from "@/lib/taxonomy";
import { STORE_IMPORT_TEMPLATE } from "@/lib/store-import";

const initialState: ImportState = {};
const categoryKo = (v: string | null) => CATEGORIES.find((c) => c.value === v)?.ko ?? "—";
const areaKo = (v: string | null) => AREAS.find((a) => a.value === v)?.ko ?? "—";

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        } catch {
          setDone(false);
        }
      }}
      className="btn btn-quiet btn-sm"
    >
      {done ? "복사했습니다" : label}
    </button>
  );
}

// 붙여 넣는 칸은 값(value)을 직접 들고 있어서, 미리보기·오류 뒤에도 내용이 지워지지 않는다.
export function ImportForm() {
  const [state, formAction, pending] = useActionState(runImport, initialState);
  const [text, setText] = useState("");
  // 마지막으로 "등록"을 누를 때 보낸 내용. 등록에 성공한 뒤 같은 내용으로 한 번 더 누르면 매장이 두 번 만들어지므로, 그 경우 버튼을 막는다.
  const [committedText, setCommittedText] = useState<string | null>(null);
  const drafts = state.drafts ?? [];
  const okCount = drafts.filter((d) => d.problems.length === 0).length;
  const justRegistered = !!state.created && state.created.length > 0 && committedText === text;

  return (
    <div className="flex flex-col gap-8">
      <section>
        <SectionHeading title="1. 매장에 보낼 양식" aside={<CopyButton text={STORE_IMPORT_TEMPLATE} label="양식 복사" />} />
        <p className="mt-3 text-caption text-muted">
          메신저 등으로 매장에 보내 채워 달라고 하세요. 여러 매장이면 매장 사이에 <code className="font-mono">---</code> 한 줄을 넣습니다.
          업종과 지역은 한국어로 적어도 됩니다(예: 피부과 → 의료, 압구정·청담 → 강남).
        </p>
        <pre className="mt-3 max-w-full overflow-x-auto whitespace-pre-wrap border border-border bg-card p-3 font-mono text-label">
          {STORE_IMPORT_TEMPLATE}
        </pre>
      </section>

      <form
        action={formAction}
        onSubmit={(e) => {
          const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
          setCommittedText(submitter?.value === "commit" ? text : null);
        }}
        className="flex flex-col gap-3"
      >
        <SectionHeading title="2. 받은 내용 붙여넣기" />
        <label htmlFor="import-text" className="sr-only">
          매장이 채워 보낸 내용
        </label>
        <textarea
          id="import-text"
          name="text"
          required
          rows={14}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"매장명: 서울피부과\n업종: 피부과\n지역: 압구정\n…\n---\n매장명: …"}
          className="field font-mono text-caption"
        />
        {state.error && <Notice tone="error">{state.error}</Notice>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" name="intent" value="preview" disabled={pending} aria-busy={pending} className="btn btn-outline">
            {pending ? "확인 중…" : "미리보기"}
          </button>
          <button
            type="submit"
            name="intent"
            value="commit"
            disabled={pending || drafts.length === 0 || okCount === 0 || justRegistered}
            className="btn btn-primary"
          >
            문제 없는 {okCount}곳 등록 (비공개)
          </button>
        </div>
        {justRegistered && (
          <p className="text-caption text-muted">
            방금 등록한 내용입니다. 같은 내용을 다시 등록하면 매장이 두 번 만들어지므로 등록 버튼을 막아 두었습니다. 다른 매장을 등록하려면 내용을
            바꿔 미리보기를 눌러 주세요.
          </p>
        )}
        <p className="text-caption text-muted">
          미리보기를 먼저 확인하세요. 등록하면 매장과 「お会計n%OFF」 쿠폰이 <b>비공개</b>로 만들어지고, 매장 관리에서 내용을 확인한 뒤 공개합니다.
          &lsquo;문제&rsquo;가 표시된 매장은 등록하지 않습니다.
        </p>
      </form>

      {drafts.length > 0 && (
        <section>
          <SectionHeading title="3. 미리보기" aside={`${drafts.length}곳`} />
          <div className="mt-3">
            <TableWrap label="일괄 등록 미리보기" minWidth="52rem">
              <thead>
                <tr>
                  <Th>매장명</Th>
                  <Th>업종</Th>
                  <Th>지역</Th>
                  <Th>할인</Th>
                  <Th>종료일</Th>
                  <Th>좌표</Th>
                  <Th>확인 사항</Th>
                </tr>
              </thead>
              <tbody>
                {drafts.map((d, i) => (
                  <tr key={`${d.name}-${i}`}>
                    <Td className="max-w-[14rem] font-bold">{d.name || "—"}</Td>
                    <Td className="whitespace-nowrap">{categoryKo(d.category)}</Td>
                    <Td className="whitespace-nowrap">{areaKo(d.area)}</Td>
                    <Td className="num whitespace-nowrap font-normal!">{d.discountPercent ? `${d.discountPercent}%` : "—"}</Td>
                    <Td className="num whitespace-nowrap font-normal!">{d.validTo}</Td>
                    <Td className="whitespace-nowrap">{d.latitude !== null ? "있음" : "—"}</Td>
                    <Td className="max-w-[20rem]">
                      {d.problems.map((p) => (
                        <p key={p} className="font-medium text-primary">
                          문제: {p}
                        </p>
                      ))}
                      {d.warnings.map((w) => (
                        <p key={w} className="text-muted">
                          참고: {w}
                        </p>
                      ))}
                      {d.problems.length === 0 && d.warnings.length === 0 && <p className="text-success">등록 가능</p>}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          </div>
        </section>
      )}

      {state.created && (
        <section>
          <SectionHeading title="4. 등록 결과" />
          <div className="mt-3 flex flex-col gap-3">
            <Notice tone={state.created.length > 0 ? "success" : "error"}>
              {state.created.length > 0
                ? `${state.created.length}곳을 비공개로 등록했습니다.`
                : "등록된 매장이 없습니다. 아래 사유를 확인해 주세요."}
            </Notice>
            {state.created.length > 0 && (
              <>
                <p className="text-caption text-muted">
                  아래 <b>직원 초대 링크</b>를 각 매장에 보내세요(48시간 유효). 매장 담당자가 링크를 열고 가입 또는 로그인하면 그 매장 직원으로 자동
                  연결되어, 휴대폰에서 QR 처리와 매출을 볼 수 있습니다. 공개는 매장 관리에서 내용을 확인한 뒤 하세요. 링크는 이 화면을 벗어나면
                  다시 볼 수 없으니 지금 복사해 두세요(직원 관리에서 새로 만들 수 있습니다).
                </p>
                <ul className="border border-border bg-card">
                  {state.created.map((c) => (
                    <li key={c.storeId} className="border-b border-border px-3 py-3 last:border-b-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold">{c.name}</span>
                        <span className="flex flex-wrap gap-2">
                          <Link href={`/admin/stores/${c.storeId}/edit`} className="btn btn-quiet btn-sm">
                            수정
                          </Link>
                          <CopyButton text={c.inviteUrl} label="초대 링크 복사" />
                        </span>
                      </div>
                      <p className="mt-1 break-all font-mono text-label text-muted">{c.inviteUrl}</p>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {state.failed && state.failed.length > 0 && (
              <div>
                <p className="text-caption font-bold text-primary">등록하지 않은 매장</p>
                <ul className="mt-1 list-disc pl-5 text-caption">
                  {state.failed.map((f, i) => (
                    <li key={`${f.name}-${i}`}>
                      {f.name}: {f.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
