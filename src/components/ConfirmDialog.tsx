"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, CheckCircle2, ShieldAlert, X } from "lucide-react";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "primary" | "warning" | "danger";
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "ยืนยันดำเนินการ",
  cancelLabel = "ยกเลิก",
  variant = "primary",
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) {
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, loading, onCancel]);

  if (!open || typeof document === "undefined") return null;

  const iconConfig =
    variant === "danger"
      ? {
          Icon: ShieldAlert,
          wrapCls: "bg-rose-100 text-rose-600 border-rose-200",
          btnCls: "bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-600 text-white",
        }
      : variant === "warning"
      ? {
          Icon: AlertTriangle,
          wrapCls: "bg-amber-100 text-amber-700 border-amber-200",
          btnCls: "bg-amber-600 hover:bg-amber-700 focus-visible:ring-amber-600 text-white",
        }
      : {
          Icon: CheckCircle2,
          wrapCls: "bg-indigo-100 text-indigo-600 border-indigo-200",
          btnCls: "bg-indigo-600 hover:bg-indigo-700 focus-visible:ring-indigo-600 text-white",
        };

  const { Icon, wrapCls, btnCls } = iconConfig;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-[80] flex items-center justify-center p-4"
    >
      <div
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs transition-opacity"
        onClick={() => {
          if (!loading) onCancel();
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md rounded-3xl bg-white border border-slate-200 shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${wrapCls}`}
            >
              <Icon className="w-5 h-5" />
            </div>
            <div className="space-y-1 pt-0.5">
              <h3 id="confirm-dialog-title" className="text-base font-black text-slate-900">
                {title}
              </h3>
              {description && (
                <div className="text-xs text-slate-600 leading-relaxed">{description}</div>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            aria-label="ปิดหน้าต่างยืนยัน"
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`px-4 py-2 rounded-xl text-xs font-bold shadow-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-60 ${btnCls}`}
          >
            {loading ? "กำลังดำเนินการ..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
