"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Maximize2, X } from "lucide-react";
import { useT } from "@/i18n/client";

// 매장 직원에게 보여줄 QR코드. 클라이언트에서 캔버스로 직접 그리기 때문에
// 페이지를 한 번 로드해두면 이후엔 인터넷 연결 없이도(로밍이 끊겨도) 보여줄 수 있다.
export function CouponQR({ code, size = 160 }: { code: string; size?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    QRCode.toCanvas(canvasRef.current, code, { width: size, margin: 1 }).catch(() => {});
  }, [code, size]);

  return <canvas ref={canvasRef} className="rounded-lg bg-white p-2" />;
}

// 계산대에서 직원이 찍기 쉽게, QR을 화면 가득 크게 보여 준다(Esc·닫기 버튼·바깥 누르기로 닫힘).
export function QrFullscreenButton({
  code,
  storeName,
  title,
  variant = "subtle",
  label,
}: {
  code: string;
  storeName?: string | null;
  title: string;
  // primary: 쿠폰 상세 하단의 큰 버튼, subtle: 마이페이지 QR 옆의 작은 버튼
  variant?: "primary" | "subtle";
  label?: string;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [size, setSize] = useState(320);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          // 화면 크기에 맞춰 QR을 최대한 크게(여는 순간 한 번 계산)
          setSize(Math.max(200, Math.min(window.innerWidth - 64, window.innerHeight - 260, 420)));
          setOpen(true);
        }}
        className={
          variant === "primary"
            ? "btn-glossy flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3.5 text-body font-bold text-primary-foreground"
            : "mt-2 inline-flex items-center gap-1.5 rounded-lg border border-primary/40 px-3 py-1.5 text-caption font-bold text-primary transition hover:bg-primary/5"
        }
      >
        <Maximize2 className={variant === "primary" ? "h-4 w-4" : "h-3.5 w-3.5"} aria-hidden="true" />
        {label ?? t("QRを大きく表示")}
      </button>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4"
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl bg-white p-5 text-center text-neutral-900 shadow-xl">
            <div className="flex items-start justify-between gap-2 text-left">
              <div className="min-w-0">
                {storeName && <p className="truncate text-caption text-neutral-500">{storeName}</p>}
                <p className="text-h3 font-bold">{title}</p>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t("閉じる")}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-neutral-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 flex justify-center">
              <CouponQR code={code} size={size} />
            </div>
            <p className="mt-3 break-all font-mono text-caption text-neutral-600">{code}</p>
            <p className="mt-2 text-caption text-neutral-500">{t("画面を明るくして、お店の方に見せてください。")}</p>
          </div>
        </div>
      )}
    </>
  );
}
