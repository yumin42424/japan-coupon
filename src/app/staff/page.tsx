import { redirect } from "next/navigation";

// /staff 는 매장용 첫 화면(QR 처리)으로 보낸다. 권한 확인은 그 화면에서 한다.
export default function StaffIndexPage() {
  redirect("/staff/redeem");
}
