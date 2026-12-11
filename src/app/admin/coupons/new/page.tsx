import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdminPage } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import { Notice } from "@/components/admin/notice";
import { CouponForm } from "../coupon-form";

export default async function NewCouponPage() {
  await requireAdminPage();
  const { data, error } = await supabaseAdmin.from("stores").select("id, name").order("name");
  const stores = (data ?? []) as { id: string; name: string }[];

  return (
    <>
      <PageHeader title="쿠폰 등록" back={{ href: "/admin/coupons", label: "쿠폰 목록" }} />
      <div className="mt-6">
        {error ? (
          <Notice tone="error">매장 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</Notice>
        ) : stores.length === 0 ? (
          <Notice tone="info">
            쿠폰을 등록하려면 먼저 매장이 있어야 합니다.{" "}
            <Link href="/admin/stores/new" className="underline underline-offset-4">
              매장 등록하기
            </Link>
          </Notice>
        ) : (
          <CouponForm stores={stores} />
        )}
      </div>
    </>
  );
}
