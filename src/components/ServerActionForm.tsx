"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";

interface ServerActionFormProps {
  action: (formData: FormData) => Promise<{ error?: string; success?: boolean } | void>;
  successMessage?: string;
  className?: string;
  confirmMessage?: string;
  resetOnSuccess?: boolean;
  children: React.ReactNode;
}

/**
 * Reusable client form wrapper for Server Actions that surface validation
 * errors and success banners instead of silently discarding action return values.
 */
export function ServerActionForm({
  action,
  successMessage,
  className = "",
  confirmMessage,
  resetOnSuccess = false,
  children,
}: ServerActionFormProps) {
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (confirmMessage && !confirm(confirmMessage)) {
      return;
    }

    const formEl = e.currentTarget;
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

  return (
    <form onSubmit={handleSubmit} className={className} aria-busy={isPending}>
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
  );
}
