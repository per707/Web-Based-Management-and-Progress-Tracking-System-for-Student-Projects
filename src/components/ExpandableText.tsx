"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, Maximize2 } from "lucide-react";

const LINE_CLAMP_MAP: Record<2 | 3 | 4, string> = {
  2: "line-clamp-2",
  3: "line-clamp-3",
  4: "line-clamp-4",
};

interface ExpandableTextProps {
  text?: string | null;
  modalTitle?: string;
  previewChars?: number;
  maxLines?: 2 | 3 | 4;
  className?: string;
  buttonClassName?: string;
  buttonLabel?: string;
  quote?: boolean;
}

export function ExpandableText({
  text,
  modalTitle = "รายละเอียดข้อความทั้งหมด",
  previewChars = 160,
  maxLines = 3,
  className = "",
  buttonClassName = "",
  buttonLabel = "เปิดอ่านทั้งหมด",
  quote = false,
}: ExpandableTextProps) {
  const [isOpen, setIsOpen] = useState(false);

  const trimmed = (text || "").trim();
  const isLong =
    trimmed.length > previewChars || trimmed.split(/\r?\n/).length > maxLines;

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen]);

  if (!trimmed) return null;

  const displayText = quote ? `“${trimmed}”` : trimmed;

  return (
    <div className="min-w-0">
      <p
        className={`whitespace-pre-wrap break-words [overflow-wrap:anywhere] ${
          isLong ? LINE_CLAMP_MAP[maxLines] : ""
        } ${className}`}
      >
        {displayText}
      </p>

      {isLong && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className={`mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:text-primary-hover hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded ${buttonClassName}`}
        >
          <Maximize2 className="w-3 h-3 shrink-0" />
          <span>{buttonLabel}</span>
        </button>
      )}

      {isOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setIsOpen(false)}
          >
            <div
              className="bg-surface border border-hairline w-full max-w-2xl max-h-[85vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-hairline flex items-center justify-between gap-3 shrink-0">
                <h3 className="text-sm sm:text-base font-bold text-ink truncate">
                  {modalTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="ปิดหน้าต่าง"
                  className="p-1.5 rounded-full text-ink-muted hover:text-ink hover:bg-surface-tonal transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto">
                <p className="text-xs sm:text-sm text-ink-secondary whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed">
                  {trimmed}
                </p>
              </div>

              <div className="px-5 py-3 border-t border-hairline bg-canvas/50 flex justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="px-4 py-1.5 rounded-full text-xs font-semibold bg-surface hover:bg-surface-tonal text-ink-secondary border border-hairline transition cursor-pointer"
                >
                  ปิด
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
