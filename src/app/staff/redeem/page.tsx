import { notFound, redirect } from "next/navigation";
import { CheckCircle2, TicketCheck } from "lucide-react";
import { auth } from "@/auth";
import { getRedeemActor } from "@/lib/staff";
import { RedeemForm } from "@/app/admin/redeem/redeem-form";
import { processStaffRedeem } from "@/app/admin/redeem/actions";
import { getT } from "@/i18n/server";

// 매장 직원용 쿠폰 사용 처리(매장용 화면의 첫 탭). 로그인하지 않았으면 로그인으로 보내고,
// 관리자도 아니고 매장 직원 연결도 없는 회원에게는 이 페이지가 있다는 사실도 알려주지 않는다(404).
// 이번 달 매출은 「売上」 탭(/staff/sales)에서 본다.
export default async function StaffRedeemPage({ searchParams }: { searchParams: Promise<{ joined?: string }> }) {
  const t = await getT();
  const session = await auth();
  if (!session?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent("/staff/redeem")}`);
  const who = await getRedeemActor();
  if (!who) notFound();
  const { joined } = await searchParams;

  return (
    <main className="mx-auto max-w-md px-5 py-8">
      {joined === "1" && (
        <p className="mb-4 flex items-start gap-1.5 rounded-xl border border-success/30 bg-success/5 p-3 text-body text-success" role="status">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {t("スタッフ登録が完了しました。お客様のQRコードを読み取ると、お会計金額を入れて使用処理できます。")}
        </p>
      )}
      <h1 className="flex items-center gap-2 text-h2 font-display tracking-tight">
        <TicketCheck className="h-6 w-6 text-primary" aria-hidden="true" />
        {t("クーポン使用処理")}
      </h1>
      <p className="mt-2 text-body text-muted">
        {t("お客様のマイページに表示されるクーポンコードを入力するか、QRコードを読み取ってください。ご自身が担当する店舗のクーポンのみ処理できます。")}
      </p>

      <div className="mt-6">
        <RedeemForm action={processStaffRedeem} resetHref="/staff/redeem" />
      </div>
    </main>
  );
}
