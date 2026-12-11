import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdminPage } from "@/lib/admin";
import { getCouponDiscountPercent } from "@/lib/sales";
import { PageHeader } from "@/components/admin/page-header";
import { Notice } from "@/components/admin/notice";
import { EditCouponForm } from "./edit-coupon-form";

export default async function EditCouponPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdminPage();
  const { id } = await params;

  const [couponRes, storesRes] = await Promise.all([
    supabaseAdmin
      .from("coupons")
      .select(
        "id, store_id, title, discount_info, valid_from, valid_to, member_only, is_active, usage_condition, regular_price, discounted_price, quantity_limit, reusable_after_days"
      )
      .eq("id", id)
      .maybeSingle(),
    supabaseAdmin.from("stores").select("id, name").order("name"),
  ]);

  const coupon = couponRes.data;
  // 형식이 틀린 ID(22P02)는 없는 쿠폰으로 본다. 그 밖의 읽기 실패는 "없음"이 아니라 오류로 알린다.
  const loadFailed = (!!couponRes.error && couponRes.error.code !== "22P02") || !!storesRes.error;
  if (!coupon && !loadFailed) notFound();
  // 할인율은 20261206 마이그레이션으로 추가되는 컬럼이라 따로 읽는다(없으면 빈 칸).
  const discountPercent = coupon ? await getCouponDiscountPercent(id) : null;

  return (
    <>
      <PageHeader title="쿠폰 수정" back={{ href: "/admin/coupons", label: "쿠폰 목록" }} />
      <div className="mt-6">
        {loadFailed || !coupon ? (
          <Notice tone="error">쿠폰 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</Notice>
        ) : (
          <EditCouponForm coupon={{ ...coupon, discount_percent: discountPercent }} stores={storesRes.data ?? []} />
        )}
      </div>
    </>
  );
}
