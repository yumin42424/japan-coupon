import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireAdminPage } from "@/lib/admin";
import { ImportForm } from "./import-form";

// 매장 일괄 등록. 운영자가 한국어로 쓰는 화면이라 이 페이지만 한국어로 둔다(다른 관리자 화면은 일본어).
export default async function StoreImportPage() {
  await requireAdminPage();
  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <Link href="/admin/stores" className="flex items-center gap-1 text-body text-muted hover:text-foreground">
        <ChevronLeft className="h-4 w-4" />
        店舗管理に戻る
      </Link>
      <h1 className="mt-3 text-h1 font-display tracking-tight">매장 일괄 등록</h1>
      <p className="mt-2 text-body text-muted">
        매장이 양식에 채워 보낸 내용을 붙여 넣으면 매장과 「전체 n% 할인」 쿠폰을 한 번에 비공개로 만들고, 매장 직원 초대 링크까지 만들어 줍니다.
      </p>
      <div className="mt-6">
        <ImportForm />
      </div>
    </main>
  );
}
