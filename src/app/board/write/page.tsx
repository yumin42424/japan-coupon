import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { PostForm } from "./post-form";
import { getT } from "@/i18n/server";
import { isBoardCategory } from "@/lib/board-categories";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("投稿する"), robots: { index: false, follow: false } };
}

export default async function WritePostPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const t = await getT();
  const session = await auth();
  const { category } = await searchParams;
  if (!session?.user) {
    redirect(`/login?callbackUrl=${encodeURIComponent(category ? `/board/write?category=${category}` : "/board/write")}`);
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-h1 font-display tracking-tight">
        {t("投稿する")}
      </h1>
      <div className="mt-6">
        <PostForm initialCategory={isBoardCategory(category) ? category : undefined} />
      </div>
    </main>
  );
}
