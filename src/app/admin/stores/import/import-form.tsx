"use client";

import { useActionState, useState } from "react";
import { AlertCircle, CheckCircle2, ClipboardCopy, MapPin } from "lucide-react";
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
      className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-caption font-medium text-muted transition hover:border-primary/40 hover:text-foreground"
    >
      <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />
      {done ? "복사됨" : label}
    </button>
  );
}

export function ImportForm() {
  const [state, formAction, pending] = useActionState(runImport, initialState);
  const [text, setText] = useState("");
  const drafts = state.drafts ?? [];
  const okCount = drafts.filter((d) => d.problems.length === 0).length;

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-2xl border border-border bg-card p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-h3">1. 매장에 보낼 양식</h2>
          <CopyButton text={STORE_IMPORT_TEMPLATE} label="양식 복사" />
        </div>
        <p className="mt-1 text-caption text-muted">
          카카오톡 등으로 매장에 보내 채워 달라고 하세요. 여러 매장이면 매장 사이에 <code>---</code> 한 줄을 넣습니다.
          업종·지역은 한국어로 적어도 됩니다(예: 피부과 → 美容医療・クリニック, 압구정·청담 → 江南).
        </p>
        <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-lg bg-background p-3 text-caption">{STORE_IMPORT_TEMPLATE}</pre>
      </section>

      <form action={formAction} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5 shadow-card">
        <h2 className="text-h3">2. 받은 내용 붙여넣기</h2>
        <textarea
          name="text"
          required
          rows={14}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"매장명: 서울피부과\n업종: 피부과\n지역: 압구정\n…\n---\n매장명: …"}
          className="rounded-lg border border-border bg-background px-3 py-2 font-mono text-caption outline-none focus:border-primary"
        />
        {state.error && (
          <p className="flex items-center gap-1.5 text-body text-primary" role="alert">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {state.error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            name="intent"
            value="preview"
            disabled={pending}
            className="rounded-lg border border-border px-4 py-2 text-body font-bold transition hover:border-primary/40 disabled:opacity-50"
          >
            {pending ? "확인 중…" : "미리보기"}
          </button>
          <button
            type="submit"
            name="intent"
            value="commit"
            disabled={pending || drafts.length === 0 || okCount === 0}
            className="btn-glossy rounded-lg px-4 py-2 text-body font-bold text-primary-foreground transition hover:brightness-105 disabled:opacity-50"
          >
            문제 없는 {okCount}곳 등록(비공개)
          </button>
        </div>
        <p className="text-caption text-muted">
          미리보기를 먼저 확인하세요. 등록하면 매장과 「お会計n%OFF」 쿠폰이 <b>비공개</b>로 만들어지고, 매장 관리에서 내용을 확인한 뒤 공개합니다.
          빨간 문제가 있는 매장은 등록하지 않습니다.
        </p>
      </form>

      {drafts.length > 0 && (
        <section className="rounded-2xl border border-border bg-card p-5 shadow-card">
          <h2 className="text-h3">3. 미리보기 ({drafts.length}곳)</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-caption">
              <thead>
                <tr className="border-b border-border text-left text-muted">
                  <th className="py-2 pr-3 font-medium">매장명</th>
                  <th className="py-2 pr-3 font-medium">업종</th>
                  <th className="py-2 pr-3 font-medium">지역</th>
                  <th className="py-2 pr-3 font-medium">할인</th>
                  <th className="py-2 pr-3 font-medium">종료일</th>
                  <th className="py-2 pr-3 font-medium">좌표</th>
                  <th className="py-2 font-medium">확인 사항</th>
                </tr>
              </thead>
              <tbody>
                {drafts.map((d, i) => (
                  <tr key={`${d.name}-${i}`} className="border-b border-border align-top last:border-0">
                    <td className="py-2 pr-3 font-medium">{d.name || "—"}</td>
                    <td className="py-2 pr-3">{categoryKo(d.category)}</td>
                    <td className="py-2 pr-3">{areaKo(d.area)}</td>
                    <td className="py-2 pr-3">{d.discountPercent ? `${d.discountPercent}%` : "—"}</td>
                    <td className="py-2 pr-3">{d.validTo}</td>
                    <td className="py-2 pr-3">
                      {d.latitude !== null ? (
                        <span className="inline-flex items-center gap-0.5 text-success">
                          <MapPin className="h-3 w-3" />
                          있음
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="py-2">
                      {d.problems.map((p) => (
                        <p key={p} className="text-primary">✕ {p}</p>
                      ))}
                      {d.warnings.map((w) => (
                        <p key={w} className="text-muted">· {w}</p>
                      ))}
                      {d.problems.length === 0 && d.warnings.length === 0 && <p className="text-success">등록 가능</p>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {state.created && (
        <section className="rounded-2xl border border-success/40 bg-success/5 p-5">
          <h2 className="flex items-center gap-1.5 text-h3 text-success">
            <CheckCircle2 className="h-5 w-5" />
            {state.created.length}곳을 비공개로 등록했습니다
          </h2>
          <p className="mt-1 text-caption text-muted">
            아래 <b>직원 초대 링크</b>를 각 매장에 보내세요(48시간 유효). 매장 담당자가 링크를 열고 가입·로그인하면 그 매장 직원으로 자동 연결되어,
            휴대폰에서 QR 처리와 매출을 볼 수 있습니다. 공개는 「店舗管理」에서 내용을 확인한 뒤 하세요.
          </p>
          <ul className="mt-3 flex flex-col gap-2">
            {state.created.map((c) => (
              <li key={c.storeId} className="rounded-lg border border-border bg-card p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{c.name}</span>
                  <span className="flex gap-1.5">
                    <a href={`/admin/stores/${c.storeId}/edit`} className="rounded-lg border border-border px-2.5 py-1 text-caption font-medium text-muted hover:text-foreground">
                      편집
                    </a>
                    <CopyButton text={c.inviteUrl} label="초대 링크 복사" />
                  </span>
                </div>
                <p className="mt-1 break-all font-mono text-label text-muted">{c.inviteUrl}</p>
              </li>
            ))}
          </ul>
          {state.failed && state.failed.length > 0 && (
            <div className="mt-4">
              <p className="text-body font-bold text-primary">등록하지 않은 매장</p>
              <ul className="mt-1 list-disc pl-5 text-caption">
                {state.failed.map((f, i) => (
                  <li key={`${f.name}-${i}`}>
                    {f.name}: {f.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
