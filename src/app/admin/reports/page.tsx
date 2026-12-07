import Link from "next/link";
import { AlertCircle, ExternalLink } from "lucide-react";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdminPage } from "@/lib/admin";
import { fetchAllRows } from "@/lib/fetch-all";
import { reportsReady } from "@/lib/community";
import { groupReports, REPORT_REASONS, type ReportRow } from "@/lib/community-rules";
import { formatDateTimeKST } from "@/lib/date";
import { ConfirmButtonForm } from "./confirm-button";
import { deleteReported, dismissReports } from "./actions";

// 커뮤니티 신고 처리. 운영자가 한국어로 쓰는 화면이라 한국어로 둔다(다른 관리자 화면은 일본어).
const REASON_KO: Record<string, string> = { spam: "스팸·광고", inappropriate: "부적절한 내용", personal_info: "개인정보 노출", other: "기타" };

type PostTarget = { id: string; title: string; body: string; created_at: string; users: { nickname: string } | null };
type CommentTarget = { id: string; body: string; post_id: string; created_at: string; users: { nickname: string } | null };

export default async function AdminReportsPage() {
  await requireAdminPage();

  if (!(await reportsReady())) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-10">
        <h1 className="text-h1 font-display tracking-tight">신고 관리</h1>
        <p className="mt-6 flex items-start gap-1.5 rounded-xl border border-border bg-card p-4 text-body text-primary" role="alert">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          신고 기능의 DB 설정이 아직 적용되지 않았습니다. db/apply/apply-post-reports.sql 을 Supabase SQL Editor에서 실행하면 사용할 수 있습니다.
        </p>
      </main>
    );
  }

  const rows = await fetchAllRows<ReportRow>("admin reports", (from, to) =>
    supabaseAdmin.from("post_reports").select("target_type, target_id, reason, detail, created_at").order("created_at", { ascending: false }).range(from, to)
  );
  const groups = groupReports(rows);
  const postIds = groups.filter((g) => g.targetType === "post").map((g) => g.targetId);
  const commentIds = groups.filter((g) => g.targetType === "comment").map((g) => g.targetId);
  const [{ data: posts }, { data: comments }] = await Promise.all([
    postIds.length
      ? supabaseAdmin.from("posts").select("id, title, body, created_at, users(nickname)").in("id", postIds)
      : Promise.resolve({ data: [] }),
    commentIds.length
      ? supabaseAdmin.from("post_comments").select("id, body, post_id, created_at, users(nickname)").in("id", commentIds)
      : Promise.resolve({ data: [] }),
  ]);
  const postById = new Map(((posts ?? []) as unknown as PostTarget[]).map((p) => [p.id, p]));
  const commentById = new Map(((comments ?? []) as unknown as CommentTarget[]).map((c) => [c.id, c]));

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-h1 font-display tracking-tight">신고 관리</h1>
      <p className="mt-2 text-body text-muted">
        회원이 신고한 게시글·댓글입니다. 많이 신고된 순서입니다. 「삭제」는 글(댓글)과 사진을 지우고, 「문제 없음」은 신고만 지웁니다.
      </p>

      {groups.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-dashed border-border p-8 text-center text-body text-muted">처리할 신고가 없습니다.</p>
      ) : (
        <ul className="mt-6 flex flex-col gap-3">
          {groups.map((g) => {
            const post = g.targetType === "post" ? postById.get(g.targetId) : undefined;
            const comment = g.targetType === "comment" ? commentById.get(g.targetId) : undefined;
            const gone = !post && !comment;
            const href = post ? `/board/${post.id}` : comment ? `/board/${comment.post_id}` : null;
            return (
              <li key={`${g.targetType}:${g.targetId}`} className="rounded-2xl border border-border bg-card p-4 shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-label font-bold text-primary">
                      {g.targetType === "post" ? "게시글" : "댓글"} · 신고 {g.count}건
                    </span>
                    <span className="text-caption text-muted">최근 {formatDateTimeKST(g.latest)}</span>
                  </span>
                  {href && (
                    <Link href={href} target="_blank" className="inline-flex items-center gap-1 text-caption text-muted underline underline-offset-4">
                      원문 보기 <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  )}
                </div>
                <p className="mt-2 text-caption text-muted">
                  사유: {REPORT_REASONS.filter((r) => g.reasons[r.value]).map((r) => `${REASON_KO[r.value]} ${g.reasons[r.value]}`).join(" · ")}
                </p>
                {gone ? (
                  <p className="mt-2 text-body text-muted">(이미 삭제된 글입니다)</p>
                ) : (
                  <div className="mt-2 rounded-lg bg-background p-3 text-body">
                    {post && <p className="font-bold">{post.title}</p>}
                    <p className="line-clamp-4 whitespace-pre-wrap">{post ? post.body : comment?.body}</p>
                    <p className="mt-1 text-caption text-muted">작성자: {(post ?? comment)?.users?.nickname ?? "—"}</p>
                  </div>
                )}
                {g.details.length > 0 && (
                  <ul className="mt-2 list-disc pl-5 text-caption text-muted">
                    {g.details.slice(0, 5).map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {!gone && (
                    <ConfirmButtonForm
                      action={deleteReported.bind(null, g.targetType, g.targetId)}
                      message={g.targetType === "post" ? "이 게시글을 삭제할까요? (댓글·사진도 함께 삭제)" : "이 댓글을 삭제할까요?"}
                      label="삭제"
                    />
                  )}
                  <form action={dismissReports.bind(null, g.targetType, g.targetId)}>
                    <button type="submit" className="rounded-lg border border-border px-3 py-1.5 text-caption font-bold transition hover:border-primary/40">
                      {gone ? "신고 정리" : "문제 없음"}
                    </button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
