import type { MetadataRoute } from "next";

// 휴대폰 「ホーム画面に追加」용 웹 앱 정보. 홈 화면에서 열면 주소창 없이 앱처럼 열리고,
// 여행 중 쿠폰(QR)을 바로 꺼내 보여 줄 수 있다. 문구는 기본 언어(일본어)로 둔다.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "K-Coupon Japan",
    short_name: "K-Coupon",
    description: "韓国のお店のクーポンを日本語で探して、店頭で画面を見せるだけ。",
    lang: "ja",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#fbfaf8",
    theme_color: "#fbfaf8",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "マイページ（GETしたクーポン）", short_name: "マイページ", url: "/mypage" },
      { name: "現在地から探す", short_name: "近くのクーポン", url: "/nearby" },
    ],
  };
}
