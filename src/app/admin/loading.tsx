// 관리자 화면을 불러오는 동안 보이는 자리 표시.
// 이 내용은 로그인 확인 전에 미리 받아질 수 있으므로, 메뉴 이름이나 데이터는 넣지 않는다.
export default function AdminLoading() {
  return (
    <p role="status" className="py-12 text-caption text-muted">
      불러오는 중입니다…
    </p>
  );
}
