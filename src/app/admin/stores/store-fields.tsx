import { CATEGORIES, AREAS } from "@/lib/taxonomy";
import { CheckField, Field } from "@/components/admin/field";

export type StoreValues = {
  name: string;
  category: string;
  area: string;
  line_available: boolean;
  popular_with_japanese: boolean;
  is_active: boolean;
  address: string | null;
  business_hours: string | null;
  reservation_info: string | null;
  latitude: number | null;
  longitude: number | null;
};

// 매장 등록·수정 폼이 같이 쓰는 입력칸. store 가 없으면 등록(빈 칸), 있으면 수정(기존 값).
// 주소·영업시간·예약 방법은 고객 화면에 그대로 나가는 내용이라 예시(placeholder)는 일본어로 둔다.
export function StoreFields({ store, error, errorField }: { store?: StoreValues; error?: string; errorField?: string }) {
  const isEdit = !!store;
  const errorOf = (name: string) => (errorField === name ? error : undefined);
  const invalid = (name: string) =>
    errorField === name ? { "aria-invalid": true as const, "aria-describedby": `${name}-error` } : {};

  return (
    <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
      <Field label="매장명" htmlFor="name" required error={errorOf("name")} hint="100자 이내" className="sm:col-span-2">
        <input
          id="name"
          type="text"
          name="name"
          required
          maxLength={100}
          defaultValue={store?.name ?? ""}
          className="field"
          {...invalid("name")}
        />
      </Field>

      <Field label="업종" htmlFor="category" required error={errorOf("category")}>
        <select id="category" name="category" required defaultValue={store?.category ?? ""} className="field" {...invalid("category")}>
          {!isEdit && (
            <option value="" disabled>
              선택하세요
            </option>
          )}
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.ko}
            </option>
          ))}
        </select>
      </Field>
      <Field label="지역" htmlFor="area" required error={errorOf("area")}>
        <select id="area" name="area" required defaultValue={store?.area ?? ""} className="field" {...invalid("area")}>
          {!isEdit && (
            <option value="" disabled>
              선택하세요
            </option>
          )}
          {AREAS.map((a) => (
            <option key={a.value} value={a.value}>
              {a.ko}
            </option>
          ))}
        </select>
      </Field>

      <Field label="주소" htmlFor="address" error={errorOf("address")} hint="200자 이내" className="sm:col-span-2">
        <input
          id="address"
          type="text"
          name="address"
          maxLength={200}
          defaultValue={store?.address ?? ""}
          placeholder={isEdit ? undefined : "ソウル特別市中区明洞…"}
          className="field"
          {...invalid("address")}
        />
      </Field>

      <Field label="위도" htmlFor="latitude" error={errorOf("latitude")}>
        <input
          id="latitude"
          type="number"
          step="any"
          name="latitude"
          defaultValue={store?.latitude ?? ""}
          placeholder="37.5636"
          className="field"
          {...invalid("latitude")}
        />
      </Field>
      <Field label="경도" htmlFor="longitude">
        <input
          id="longitude"
          type="number"
          step="any"
          name="longitude"
          defaultValue={store?.longitude ?? ""}
          placeholder="126.9834"
          className="field"
          {...(errorField === "latitude" ? { "aria-invalid": true as const, "aria-describedby": "latitude-error" } : {})}
        />
      </Field>
      <p className="-mt-3 text-label text-muted sm:col-span-2">
        구글 지도에서 매장을 찾아 마우스 오른쪽 버튼을 누르면 좌표를 복사할 수 있습니다. 위도와 경도는 둘 다 입력하거나 둘 다 비워 둡니다.
        좌표가 없으면 &lsquo;내 위치에서 찾기&rsquo;에는 나오지 않습니다.
      </p>

      <Field label="영업시간" htmlFor="businessHours" error={errorOf("businessHours")} hint="200자 이내">
        <input
          id="businessHours"
          type="text"
          name="businessHours"
          maxLength={200}
          defaultValue={store?.business_hours ?? ""}
          placeholder={isEdit ? undefined : "10:00〜20:00"}
          className="field"
          {...invalid("businessHours")}
        />
      </Field>
      <Field label="예약 방법" htmlFor="reservationInfo" error={errorOf("reservationInfo")} hint="300자 이내">
        <input
          id="reservationInfo"
          type="text"
          name="reservationInfo"
          maxLength={300}
          defaultValue={store?.reservation_info ?? ""}
          placeholder={isEdit ? undefined : "LINE公式アカウントから予約"}
          className="field"
          {...invalid("reservationInfo")}
        />
      </Field>

      <div className="flex flex-col gap-3 border-t border-border pt-5 sm:col-span-2">
        <CheckField name="lineAvailable" label="일본어 응대 가능" defaultChecked={store?.line_available} />
        <CheckField name="popularWithJapanese" label="일본인에게 인기 있는 매장" defaultChecked={store?.popular_with_japanese} />
        {isEdit ? (
          <CheckField
            name="isActive"
            label="공개"
            hint="끄면 일시 중지되어, 이 매장의 쿠폰도 고객 화면에서 보이지 않습니다."
            defaultChecked={store.is_active}
          />
        ) : (
          <CheckField
            name="isActive"
            label="등록과 동시에 공개"
            hint="체크하지 않으면 비공개로 등록됩니다. 내용을 확인한 뒤 수정 화면에서 공개할 수 있습니다. 공개하는 시점에 이 지역에 관심을 둔 회원(LINE 알림에 동의한 회원)에게 새 매장 알림이 갑니다."
          />
        )}
        <CheckField
          name="skipNotice"
          label="공개할 때 LINE 알림을 보내지 않음"
          hint="테스트용 매장이거나 내용을 고쳐 다시 공개하는 경우처럼, 관심 지역 회원에게 '새 매장' 알림을 보내고 싶지 않을 때 체크합니다."
        />
      </div>
    </div>
  );
}
