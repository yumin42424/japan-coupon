"use client";

import { useEffect, useState } from "react";

/** ヘッダーの見た目だけを担当するクライアント境界 — 紙色の地に罫線1本。
 * スクロールすると罫線が墨色に変わり、本文との境目がはっきりする（ぼかし・影は使わない）。 */
export function ScrollHeader({ children }: { children: React.ReactNode }) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-20 border-b bg-background px-5 transition-colors duration-200 sm:px-6 ${
        scrolled ? "border-foreground" : "border-border"
      }`}
    >
      {children}
    </header>
  );
}
