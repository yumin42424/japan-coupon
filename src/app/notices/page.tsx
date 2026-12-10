import type { Metadata } from "next";
import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { dateKST } from "@/lib/date";
import { PageHeader } from "@/components/page-header";
import { getT } from "@/i18n/server";
import { translateRows } from "@/i18n/content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("お知らせ") };
}

type NoticeRow = {
  id: string;
  title: string;
  published_at: string;
};

export default async function NoticesPage() {
  const t = await getT();
  const { data } = await supabaseAdmin
    .from("notices")
    .select("id, title, published_at")
    .lte("published_at", new Date().toISOString())
    .order("published_at", { ascending: false });

  const notices = await translateRows((data ?? []) as NoticeRow[], ["title"]);

  return (
    <main>
      <PageHeader width="text" eyebrow="News" title={t("お知らせ")} />
      <div className="mx-auto max-w-3xl px-5 py-6 sm:px-6 lg:py-10">
        {notices.length === 0 ? (
          <p className="border-y border-border py-12 text-center text-body text-foreground/80">{t("お知らせはまだありません。")}</p>
        ) : (
          <ul className="border-t border-foreground">
            {notices.map((notice) => (
              <li key={notice.id} className="border-b border-border">
                <Link href={`/notices/${notice.id}`} className="group grid gap-1 py-4 sm:grid-cols-[7.5rem_1fr] sm:gap-4">
                  <span className="num text-caption font-normal text-muted">{dateKST(notice.published_at)}</span>
                  <span className="text-body font-bold underline-offset-4 group-hover:underline">{notice.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
