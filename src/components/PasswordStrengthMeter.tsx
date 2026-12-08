"use client";

import { evaluatePassword } from "@/lib/passwordPolicy";
import { Check, Circle, X } from "lucide-react";

interface PasswordStrengthMeterProps {
  password: string;
  confirmPassword: string;
  studentCode?: string;
  progressive?: boolean;
  isActive?: boolean;
}

export function PasswordStrengthMeter({
  password,
  confirmPassword,
  studentCode,
  progressive = false,
  isActive = true,
}: PasswordStrengthMeterProps) {
  const evalRes = evaluatePassword(password, studentCode);
  const hasTyped = password.length > 0;
  const hasConfirm = confirmPassword.length > 0;
  const isConfirmMatch = hasConfirm && password === confirmPassword;

  const shouldReveal = !progressive || isActive || hasTyped || hasConfirm;

  const barColors: Record<0 | 1 | 2 | 3 | 4, string> = {
    0: "bg-hairline",
    1: "bg-rose-500",
    2: "bg-amber-500",
    3: "bg-sky-500",
    4: "bg-emerald-600",
  };

  const badgeColors: Record<0 | 1 | 2 | 3 | 4, string> = {
    0: "bg-canvas text-ink-muted",
    1: "bg-status-danger-bg text-status-danger-fg",
    2: "bg-status-warning-bg text-status-warning-fg",
    3: "bg-status-info-bg text-status-info-fg",
    4: "bg-status-success-bg text-status-success-fg",
  };

  const rules = [
    {
      ok: evalRes.hasValidLength,
      label: "ความยาว 8–72 ตัวอักษร",
    },
    {
      ok: evalRes.hasLetter && evalRes.hasNumber,
      label: "มีทั้งตัวอักษรภาษาอังกฤษ A–Z / a–z และตัวเลข 0–9",
    },
    {
      ok: evalRes.hasNoWhitespace,
      label: "ไม่มีช่องว่างหรือเว้นวรรค",
    },
    {
      ok: evalRes.notStudentCode && evalRes.notCommonWeak,
      label: "ไม่เหมือนรหัสนักศึกษา และไม่ใช้คำที่เดาง่าย",
    },
  ];

  // Progressive disclosure collapsed single-line green state once all 4 rules pass
  if (progressive && hasTyped && evalRes.isValid) {
    return (
      <div
        className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
          shouldReveal ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div className="overflow-hidden">
          <div className="space-y-1.5">
            <div className="px-3.5 py-2.5 rounded-2xl bg-status-success-bg border border-emerald-200 flex items-center justify-between gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-status-success-fg">
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>รหัสผ่านตรงตามเงื่อนไขความปลอดภัย</span>
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full font-bold shrink-0 ${
                  badgeColors[evalRes.strengthLevel]
                }`}
              >
                {evalRes.strengthLabel}
              </span>
            </div>

            {hasConfirm && !isConfirmMatch && (
              <div className="px-3.5 py-2 rounded-2xl bg-status-danger-bg border border-rose-200 flex items-center gap-1.5 text-[11px] font-semibold text-status-danger-fg">
                <X className="w-3.5 h-3.5 shrink-0" />
                <span>รหัสผ่านทั้งสองช่องยังไม่ตรงกัน</span>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const innerContent = (
    <div className="p-3.5 rounded-2xl bg-canvas/70 border border-hairline space-y-2.5 text-[11px]">
      {/* Strength bar + label */}
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-ink-secondary">
          ความแข็งแกร่งของรหัสผ่าน
        </span>
        {hasTyped ? (
          <span
            className={`px-2.5 py-0.5 rounded-full font-bold ${
              badgeColors[evalRes.strengthLevel]
            }`}
          >
            {evalRes.strengthLabel}
          </span>
        ) : (
          <span className="text-ink-muted">กรุณาตั้งรหัสผ่านตามเงื่อนไข</span>
        )}
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        {[1, 2, 3, 4].map((stepIdx) => {
          const filled = evalRes.strengthLevel >= stepIdx;
          return (
            <div
              key={stepIdx}
              className={`h-1.5 rounded-full transition-colors ${
                filled ? barColors[evalRes.strengthLevel] : "bg-hairline"
              }`}
            />
          );
        })}
      </div>

      {/* Checklist */}
      <ul className="space-y-1 text-ink-secondary">
        {rules.map((r) => {
          const passed = hasTyped && r.ok;
          return (
            <li key={r.label} className="flex items-start gap-1.5">
              {passed ? (
                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
              ) : hasTyped && !r.ok ? (
                <X className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-3 h-3 text-ink-muted shrink-0 mt-0.5" />
              )}
              <span className={passed ? "text-emerald-800 font-medium" : ""}>
                {r.label}
              </span>
            </li>
          );
        })}
      </ul>

      {!progressive && (
        <p className="text-[11px] text-ink-muted leading-relaxed">
          คำแนะนำเพื่อความปลอดภัยสูง: ควรผสมตัวพิมพ์ใหญ่-เล็ก ตัวเลข และอักขระพิเศษ หรือตั้งยาว 12 ตัวขึ้นไป
        </p>
      )}

      {hasConfirm && (
        <div
          className={`flex items-center gap-1.5 font-semibold pt-1 border-t border-hairline/70 ${
            isConfirmMatch ? "text-emerald-700" : "text-rose-600"
          }`}
        >
          {isConfirmMatch ? (
            <>
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>รหัสผ่านทั้งสองช่องตรงกัน</span>
            </>
          ) : (
            <>
              <X className="w-3.5 h-3.5 shrink-0" />
              <span>รหัสผ่านทั้งสองช่องยังไม่ตรงกัน</span>
            </>
          )}
        </div>
      )}
    </div>
  );

  if (!progressive) {
    return innerContent;
  }

  return (
    <div
      className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
        shouldReveal ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      }`}
    >
      <div className="overflow-hidden">{innerContent}</div>
    </div>
  );
}
