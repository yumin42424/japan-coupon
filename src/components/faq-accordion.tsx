"use client";

import { useId, useState } from "react";
import { Minus, Plus } from "lucide-react";

export type FaqItem = { q: string; a: string };

// 질문 목록 — 선으로만 나눈다. 열림/닫힘은 +/− 로 표시한다.
export function FaqAccordion({ items }: { items: FaqItem[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const baseId = useId();

  return (
    <div className="border-t border-foreground">
      {items.map((item, i) => {
        const isOpen = openIndex === i;
        const panelId = `${baseId}-${i}`;
        return (
          <div key={item.q} className="border-b border-border">
            <button
              type="button"
              onClick={() => setOpenIndex(isOpen ? null : i)}
              aria-expanded={isOpen}
              aria-controls={panelId}
              className="flex w-full items-start justify-between gap-4 py-4 text-left text-body font-bold lg:py-5"
            >
              <span>{item.q}</span>
              {isOpen ? (
                <Minus aria-hidden="true" className="mt-1 h-4 w-4 shrink-0" />
              ) : (
                <Plus aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-muted" />
              )}
            </button>
            <p id={panelId} hidden={!isOpen} className="max-w-2xl pb-5 text-body text-foreground/80">
              {item.a}
            </p>
          </div>
        );
      })}
    </div>
  );
}
