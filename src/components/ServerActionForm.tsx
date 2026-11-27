"use client";

import { useRef, useState, useTransition } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";

interface ServerActionFormProps {
  action: (formData: FormData) => Promise<{ error?: string; success?: boolean } | void>;
  successMessage?: string;
  className?: string;
  confirmMessage?: string;
  confirmTitle?: string;
  confirmVariant?: "primary" | "warning" | "danger";
  resetOnSuccess?: boolean;
  children: React.ReactNode;
}

/**
 * Reusable client form wrapper for Server Actions that surface validation
 * errors, success banners, and custom confirmation popups (never native window.confirm).
 */
export function ServerActionForm({
  action,
  successMessage,
  className = "",
  confirmMessage,
  confirmTitle = "ยืนยันการดำเนินการ",
  confirmVariant = "danger",
  resetOnSuccess = false,
  children,
}: ServerActionFormProps) {
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const formRef = useRef<HTMLFormElement | null>(null);

  const executeAction = (formEl: HTMLFormElement) => {
    const fd = new FormData(formEl);
    setErrorMsg(null);
    setSuccessMsg(null);

    startTransition(async () => {
      const res = await action(fd);
      if (res && "error" in res && res.error) {
        setErrorMsg(res.error);
      } else {
        if (successMessage) {
          setSuccessMsg(successMessage);
        }
        if (resetOnSuccess) {
          formEl.reset();
        }
      }
    });
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    formRef.current = formEl;

    if (confirmMessage) {
      setShowConfirm(true);
      return;
    }

    executeAction(formEl);
  };

  return (
    <>
      {confirmMessage && (
        <ConfirmDialog
          open={showConfirm}
          title={confirmTitle}
          description={confirmMessage}
          confirmLabel="ยืนยันดำเนินการ"
          variant={confirmVariant}
          loading={isPending}
          onConfirm={() => {
            setShowConfirm(false);
            if (formRef.current) {
              executeAction(formRef.current);
            }
          }}
          onCancel={() => setShowConfirm(false)}
        />
      )}

      <form ref={formRef} onSubmit={handleSubmit} className={className} aria-busy={isPending}>
        {errorMsg && (
          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
            <span className="font-semibold">{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
            <span className="font-semibold">{successMsg}</span>
          </div>
        )}
        {children}
      </form>
    </>
  );
}
