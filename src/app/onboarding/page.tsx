import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarHeart } from "lucide-react";
import { auth } from "@/auth";
import { saveOnboarding } from "./actions";
import { CATEGORIES, AREAS } from "@/lib/taxonomy";
import { CATEGORY_ICONS, AreaIcon } from "@/lib/taxonomy-icons";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { getT } from "@/i18n/server";
import { supabaseAdmin } from "@/lib/supabase-admin";

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; mail?: string }>;
}) {
  const t = await getT();
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }
  const { callbackUrl: rawCallbackUrl, mail } = await searchParams;
  const callbackUrl = safeRedirectPath(rawCallbackUrl, "");

  // 마이페이지의 「編集」으로 다시 들어온 회원은 이미 고른 값이 있다. 빈 폼으로 열면 그대로 저장했을 때
  // 여행일·관심사가 지워지므로(saveOnboarding은 삭제 후 다시 넣는다), 저장된 값을 미리 채워 둔다.
  const userId = session.user.id;
  const [profileRes, categoryRes, areaRes] = await Promise.all([
    supabaseAdmin.from("users").select("travel_date").eq("id", userId).maybeSingle(),
    supabaseAdmin.from("user_interest_categories").select("category").eq("user_id", userId),
    supabaseAdmin.from("user_interest_areas").select("area").eq("user_id", userId),
  ]);
  const savedTravelDate = (profileRes.data?.travel_date as string | null | undefined) ?? "";
  const savedCategories = new Set((categoryRes.data ?? []).map((r) => r.category as string));
  const savedAreas = new Set((areaRes.data ?? []).map((r) => r.area as string));

  return (
    <main className="mx-auto flex min-h-[calc(100vh-65px)] max-w-md flex-col justify-center px-6 py-12">
      {mail === "failed" && (
        <p role="alert" className="mb-6 rounded-xl border border-border bg-card px-4 py-3 text-caption text-muted">
          {t("登録は完了しましたが、確認メールを送信できませんでした。メールアドレスの確認は、あとでマイページから再送できます。")}
        </p>
      )}
      <h1 className="text-h1 font-display tracking-tight">
        {t("韓国旅行について教えてください")}
      </h1>
      <p className="mt-2 text-body text-muted">
        {t("クーポンが公開されたときに、興味に合わせてご紹介します。")}
      </p>

      <form action={saveOnboarding} className="mt-8 flex flex-col gap-8">
        {callbackUrl && <input type="hidden" name="callbackUrl" value={callbackUrl} />}
        <label className="flex flex-col gap-1.5 text-body font-medium">
          <span className="flex items-center gap-1.5">
            <CalendarHeart className="h-4 w-4 text-primary" />
            {t("韓国旅行の予定日")}
          </span>
          <input
            type="date"
            name="travelDate"
            defaultValue={savedTravelDate}
            className="rounded-xl border border-border bg-card px-3.5 py-2.5 font-normal outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
          />
        </label>

        <fieldset className="flex flex-col gap-3">
          <legend className="text-body font-medium">
            {t("どんな情報に興味がありますか？")}
          </legend>
          <div className="flex flex-wrap gap-2 text-body">
            {CATEGORIES.map((category) => {
              const Icon = CATEGORY_ICONS[category.value];
              return (
                <label
                  key={category.value}
                  className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 py-2 font-medium transition has-checked:border-primary has-checked:bg-primary/10 has-checked:text-primary"
                >
                  <input
                    type="checkbox"
                    name="categories"
                    value={category.value}
                    defaultChecked={savedCategories.has(category.value)}
                    className="sr-only"
                  />
                  <Icon className="h-4 w-4" strokeWidth={2.25} />
                  {t(category.ja)}
                </label>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="text-body font-medium">
            {t("主に行きたいエリアは？")}
          </legend>
          <div className="flex flex-wrap gap-2 text-body">
            {AREAS.map((area) => (
              <label
                key={area.value}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 py-2 font-medium transition has-checked:border-primary has-checked:bg-primary/10 has-checked:text-primary"
              >
                <input
                  type="checkbox"
                  name="areas"
                  value={area.value}
                  defaultChecked={savedAreas.has(area.value)}
                  className="sr-only"
                />
                <AreaIcon className="h-4 w-4" strokeWidth={2.25} />
                {t(area.ja)}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex flex-col items-center gap-3">
          <button
            type="submit"
            className="btn-glossy w-full rounded-lg px-4 py-3.5 text-body font-bold text-primary-foreground transition hover:brightness-105"
          >
            {t("保存する")}
          </button>
          <Link
            href={callbackUrl || "/"}
            className="text-body text-muted underline underline-offset-4 hover:text-foreground"
          >
            {t("あとで設定する")}
          </Link>
        </div>
      </form>
    </main>
  );
}
