import { CheckField, Field } from "@/components/admin/field";

export type StoreOption = { id: string; name: string };

export type CouponValues = {
  store_id: string;
  title: string;
  discount_info: string | null;
  valid_from: string;
  valid_to: string;
  member_only: boolean;
  is_active: boolean;
  usage_condition: string | null;
  regular_price: number | null;
  discounted_price: number | null;
  quantity_limit: number | null;
  reusable_after_days: number | null;
  discount_percent?: number | null;
};

// 쿠폰 등록·수정 폼이 같이 쓰는 입력칸. coupon 이 없으면 등록(빈 칸), 있으면 수정(기존 값).
// 쿠폰명·할인 내용·이용 조건은 고객 화면에 그대로 나가는 내용이라 예시(placeholder)는 일본어로 둔다.
export function CouponFields({
  stores,
  coupon,
  error,
  errorField,
}: {
  stores: StoreOption[];
  coupon?: CouponValues;
  error?: string;
  errorField?: string;
}) {
  const isEdit = !!coupon;
  // 오류가 난 칸에만 오류 문구와 aria 속성을 붙인다.
  const errorOf = (name: string) => (errorField === name ? error : undefined);
  const invalid = (name: string) =>
    errorField === name ? { "aria-invalid": true as const, "aria-describedby": `${name}-error` } : {};

  return (
    <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
      <Field label="매장" htmlFor="storeId" required error={errorOf("storeId")} className="sm:col-span-2">
        <select id="storeId" name="storeId" required defaultValue={coupon?.store_id ?? ""} className="field" {...invalid("storeId")}>
          {!isEdit && (
            <option value="" disabled>
              매장을 선택하세요
            </option>
          )}
          {stores.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </Field>

      <Field label="쿠폰명" htmlFor="title" required error={errorOf("title")} hint="100자 이내" className="sm:col-span-2">
        <input
          id="title"
          type="text"
          name="title"
          required
          maxLength={100}
          defaultValue={coupon?.title ?? ""}
          placeholder={isEdit ? undefined : "初回来店20%OFF"}
          className="field"
          {...invalid("title")}
        />
      </Field>

      <Field label="할인 내용" htmlFor="discountInfo" error={errorOf("discountInfo")} hint="카드에 짧게 표시되는 문구" className="sm:col-span-2">
        <input
          id="discountInfo"
          type="text"
          name="discountInfo"
          maxLength={100}
          defaultValue={coupon?.discount_info ?? ""}
          placeholder={isEdit ? undefined : "20% OFF"}
          className="field"
          {...invalid("discountInfo")}
        />
      </Field>

      <Field label="정가 (원)" htmlFor="regularPrice" error={errorOf("regularPrice")}>
        <input
          id="regularPrice"
          type="number"
          name="regularPrice"
          min={0}
          inputMode="numeric"
          defaultValue={coupon?.regular_price ?? ""}
          placeholder={isEdit ? undefined : "10000"}
          className="field"
          {...invalid("regularPrice")}
        />
      </Field>
      <Field label="쿠폰 가격 (원)" htmlFor="discountedPrice" error={errorOf("discountedPrice")}>
        <input
          id="discountedPrice"
          type="number"
          name="discountedPrice"
          min={0}
          inputMode="numeric"
          defaultValue={coupon?.discounted_price ?? ""}
          placeholder={isEdit ? undefined : "8000"}
          className="field"
          {...invalid("discountedPrice")}
        />
      </Field>

      <Field label="이용 조건" htmlFor="usageCondition" error={errorOf("usageCondition")} hint="300자 이내" className="sm:col-span-2">
        <input
          id="usageCondition"
          type="text"
          name="usageCondition"
          maxLength={300}
          defaultValue={coupon?.usage_condition ?? ""}
          placeholder={isEdit ? undefined : "1名様1回限り"}
          className="field"
          {...invalid("usageCondition")}
        />
      </Field>

      <Field label="시작일" htmlFor="validFrom" required error={errorOf("validFrom")}>
        <input
          id="validFrom"
          type="date"
          name="validFrom"
          required
          defaultValue={coupon?.valid_from ?? ""}
          className="field"
          {...invalid("validFrom")}
        />
      </Field>
      <Field label="종료일" htmlFor="validTo" required error={errorOf("validTo")}>
        <input
          id="validTo"
          type="date"
          name="validTo"
          required
          defaultValue={coupon?.valid_to ?? ""}
          className="field"
          {...invalid("validTo")}
        />
      </Field>

      <Field
        label="할인율 (%)"
        htmlFor="discountPercent"
        error={errorOf("discountPercent")}
        hint="'전 메뉴 10% 할인'처럼 비율로 깎는 쿠폰이면 입력합니다. 매장에서 사용 처리할 때 결제 금액을 넣으면 할인액과 실제 결제액을 계산해 기록합니다(매장별 매출 확인용)."
        className="sm:col-span-2"
      >
        <input
          id="discountPercent"
          type="number"
          name="discountPercent"
          min={1}
          max={100}
          inputMode="numeric"
          defaultValue={coupon?.discount_percent ?? ""}
          placeholder="예: 10"
          className="field sm:max-w-[12rem]"
          {...invalid("discountPercent")}
        />
      </Field>

      <Field label="선착순 수량" htmlFor="quantityLimit" error={errorOf("quantityLimit")} hint="비워 두면 수량 제한이 없습니다.">
        <input
          id="quantityLimit"
          type="number"
          name="quantityLimit"
          min={1}
          inputMode="numeric"
          defaultValue={coupon?.quantity_limit ?? ""}
          className="field"
          {...invalid("quantityLimit")}
        />
      </Field>
      <Field
        label="재사용 간격 (일)"
        htmlFor="reusableAfterDays"
        error={errorOf("reusableAfterDays")}
        hint="비워 두면 1인 1회만 받을 수 있습니다. 예: 30 → 30일마다 다시 받을 수 있음"
      >
        <input
          id="reusableAfterDays"
          type="number"
          name="reusableAfterDays"
          min={1}
          max={365}
          inputMode="numeric"
          defaultValue={coupon?.reusable_after_days ?? ""}
          className="field"
          {...invalid("reusableAfterDays")}
        />
      </Field>

      <div className="flex flex-col gap-3 border-t border-border pt-5 sm:col-span-2">
        <CheckField name="memberOnly" label="회원 전용 쿠폰" defaultChecked={coupon ? coupon.member_only : true} />
        {isEdit ? (
          <CheckField
            name="isActive"
            label="공개"
            hint="끄면 일시 중지되어 고객 화면에서 보이지 않습니다."
            defaultChecked={coupon.is_active}
          />
        ) : (
          <CheckField
            name="isActive"
            label="등록과 동시에 공개"
            hint="체크하지 않으면 비공개로 등록됩니다. 내용을 확인한 뒤 수정 화면에서 공개할 수 있습니다. 매장이 비공개인 동안에는 쿠폰을 공개해도 고객에게 보이지 않습니다."
          />
        )}
      </div>
    </div>
  );
}
