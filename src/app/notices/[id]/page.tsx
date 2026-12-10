import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { ChevronLeft } from "lucide-react";
import { dateKST } from "@/lib/date";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getT } from "@/i18n/server";
import { getIsAdmin } from "@/lib/admin";
import { translateRow } from "@/i18n/content";
import { NOTICE_TEXT } from "@/i18n/content-fields";
import { AutoTranslatedNote } from "@/components/auto-translated-note";

// 탭 제목 = 공지 제목. 아직 공개 전인 공지는 제목도 내보내지 않는다(본문과 같은 기준).
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const { data } = await supabaseAdmin.from("notices").select("title, published_at").eq("id", id).maybeSingle();
  if (!data || new Date(data.published_at) > new Date()) return {};
  const notice = await translateRow(data, ["title"]);
  return { title: notice.title };
}

export default async function NoticeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const t = await getT();
  const { id } = await params;

  const { data: storedNotice } = await supabaseAdmin
    .from("notices")
    .select("id, title, body, published_at")
    .eq("id", id)
    .maybeSingle();

  // 목록과 같은 기준: 공개 시각이 아직 오지 않은 공지는 주소를 알아도 열리지 않는다(관리자는 미리 확인할 수 있다).
  if (!storedNotice) notFound();
  if (new Date(storedNotice.published_at) > new Date() && !(await getIsAdmin())) notFound();
  const notice = await translateRow(storedNotice, NOTICE_TEXT);

  return (
    <main className="mx-auto max-w-3xl px-5 py-7 sm:px-6 lg:py-12">
      <Link href="/notices" className="-ml-1 inline-flex items-center gap-0.5 py-1 text-caption text-muted transition-colors hover:text-foreground">
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        {t("お知らせ一覧に戻る")}
      </Link>

      <header className="mt-3 border-b border-foreground pb-5">
        <p className="num text-caption font-normal text-muted">{dateKST(notice.published_at)}</p>
        <h1 className="text-h1 mt-1.5 break-words">{notice.title}</h1>
      </header>

      <div className="mt-6 whitespace-pre-wrap text-body-lg">{notice.body}</div>
      <AutoTranslatedNote />
    </main>
  );
}
