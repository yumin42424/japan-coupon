"use client";

import { useEffect, useRef } from "react";
import { recordView } from "./actions";

// 같은 탭에서 이 시간 안에 다시 연 것(새로고침·뒤로 가기)은 조회수로 다시 세지 않는다.
const VIEW_DEDUPE_MS = 30 * 60 * 1000;

function seenRecently(couponId: string): boolean {
  try {
    const key = `viewed:${couponId}`;
    const last = Number(sessionStorage.getItem(key));
    if (Number.isFinite(last) && last > 0 && Date.now() - last < VIEW_DEDUPE_MS) return true;
    sessionStorage.setItem(key, String(Date.now()));
  } catch {
    // 저장소를 쓸 수 없는 환경(사파리 개인 정보 보호 모드 등)에서는 예전처럼 매번 센다.
  }
  return false;
}

// Link prefetch는 백그라운드에서 데이터만 미리 받아올 뿐 이 컴포넌트를 마운트하지 않는다.
// useEffect는 사용자가 실제로 이 화면을 렌더링(방문)했을 때만 실행되므로,
// 여기서 조회 이벤트를 기록해야 prefetch로 인한 과카운팅을 막을 수 있다.
export function ViewTracker({ couponId }: { couponId: string }) {
  const firedRef = useRef(false);

  useEffect(() => {
    if (firedRef.current) return;
    firedRef.current = true;
    if (seenRecently(couponId)) return;
    recordView(couponId);
  }, [couponId]);

  return null;
}
