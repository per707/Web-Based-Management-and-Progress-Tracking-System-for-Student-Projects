"use client";

import React, { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { changeOwnPasswordAction } from "@/actions/profileActions";
import {
  requestOwnPasswordResetOtpAction,
  verifyOwnPasswordResetOtpAction,
} from "@/actions/registrationActions";
import { PasswordStrengthMeter } from "@/components/PasswordStrengthMeter";
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  validatePasswordPolicy,
} from "@/lib/passwordPolicy";

export interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
  identifierForPolicy: string;
  canUseOtpReset?: boolean;
  studentEmail?: string | null;
}

export function ChangePasswordModal({
  open,
  onClose,
  identifierForPolicy,
  canUseOtpReset = false,
  studentEmail = null,
}: ChangePasswordModalProps) {
  const [isPending, startTransition] = useTransition();
  const [mode, setMode] = useState<"CURRENT" | "OTP">("CURRENT");
  const [otpStep, setOtpStep] = useState<1 | 2>(1);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);

  const [otp, setOtp] = useState("");
  const [targetEmail, setTargetEmail] = useState(studentEmail || "");
  const [devHint, setDevHint] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Reset modal form state whenever opened or closed
  useEffect(() => {
    if (!open) {
      setMode("CURRENT");
      setOtpStep(1);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowPasswords(false);
      setOtp("");
      setErrorMsg(null);
      setInfoMsg(null);
      setDevHint(false);
    }
  }, [open]);

  // Countdown timer for Resend OTP button
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  // Body scroll lock & Escape handler
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isPending) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, isPending, onClose]);

  const handleSubmitCurrent = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const policyError = validatePasswordPolicy(
      newPassword,
      confirmPassword,
      identifierForPolicy
    );
    if (policyError) {
      setErrorMsg(policyError);
      return;
    }

    const fd = new FormData();
    fd.set("currentPassword", currentPassword);
    fd.set("newPassword", newPassword);
    fd.set("confirmPassword", confirmPassword);

    startTransition(async () => {
      const res = await changeOwnPasswordAction(fd);
      if (res?.error) {
        setErrorMsg(res.error);
        return;
      }
      if (res?.requireRelogin) {
        window.location.assign("/login?pwChanged=1");
        return;
      }
      onClose();
    });
  };

  const handleRequestOtp = () => {
    setErrorMsg(null);
    setInfoMsg(null);

    startTransition(async () => {
      const res = await requestOwnPasswordResetOtpAction();
      if ("error" in res && res.error) {
        setErrorMsg(res.error);
        return;
      }
      if ("success" in res && res.success) {
        setTargetEmail(res.email || studentEmail || "");
        setDevHint(Boolean(res.devHint));
        setCooldown(res.cooldownSeconds ?? 60);
        setOtpStep(2);
        setInfoMsg(
          `ส่งรหัส OTP 6 หลักไปยังอีเมล ${res.email || studentEmail} เรียบร้อยแล้ว`
        );
      }
    });
  };

  const handleVerifyOtpReset = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const policyError = validatePasswordPolicy(
      newPassword,
      confirmPassword,
      identifierForPolicy
    );
    if (policyError) {
      setErrorMsg(policyError);
      return;
    }

    const fd = new FormData();
    fd.set("otp", otp);
    fd.set("newPassword", newPassword);
    fd.set("confirmPassword", confirmPassword);

    startTransition(async () => {
      const res = await verifyOwnPasswordResetOtpAction(fd);
      if ("error" in res && res.error) {
        setErrorMsg(res.error);
        return;
      }
      if ("requireRelogin" in res && res.requireRelogin) {
        window.location.assign("/login?pwChanged=1");
        return;
      }
      onClose();
    });
  };

  if (!open || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={() => !isPending && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="change-password-modal-title"
        className="bg-surface border border-hairline w-full max-w-lg max-h-[92vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-hairline flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h3
                id="change-password-modal-title"
                className="text-base font-black text-ink"
              >
                {mode === "CURRENT"
                  ? "เปลี่ยนรหัสผ่าน"
                  : "ตั้งรหัสผ่านใหม่ด้วย OTP อีเมลวิทยาลัย"}
              </h3>
              <p className="text-[11px] text-ink-muted">
                {mode === "CURRENT"
                  ? "ยืนยันรหัสผ่านเดิมเพื่อเปลี่ยนเป็นรหัสผ่านใหม่"
                  : "สำหรับกรณีจำรหัสผ่านปัจจุบันไม่ได้"}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isPending}
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="p-2 rounded-full text-ink-muted hover:text-ink hover:bg-surface-tonal disabled:opacity-40 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2 font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {mode === "CURRENT" ? (
            <form onSubmit={handleSubmitCurrent} className="space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="modal-current-pw"
                    className="font-bold text-ink-secondary"
                  >
                    รหัสผ่านปัจจุบัน *
                  </label>
                  {canUseOtpReset && (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => {
                        setMode("OTP");
                        setOtpStep(1);
                        setErrorMsg(null);
                        setInfoMsg(null);
                      }}
                      className="text-[11px] font-bold text-primary hover:underline cursor-pointer"
                    >
                      ลืมรหัสผ่านปัจจุบัน? ยืนยันด้วย OTP
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="modal-current-pw"
                    type={showPasswords ? "text" : "password"}
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="กรอกรหัสผ่านปัจจุบัน"
                    className="w-full p-3 pr-10 rounded-2xl border border-hairline bg-surface focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswords((v) => !v)}
                    aria-label={showPasswords ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                    className="absolute right-3 top-3 text-ink-muted hover:text-ink"
                  >
                    {showPasswords ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="modal-new-pw"
                    className="block font-bold text-ink-secondary mb-1"
                  >
                    รหัสผ่านใหม่ *
                  </label>
                  <input
                    id="modal-new-pw"
                    type={showPasswords ? "text" : "password"}
                    required
                    minLength={MIN_PASSWORD_LENGTH}
                    maxLength={MAX_PASSWORD_LENGTH}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="อย่างน้อย 8 ตัวอักษร"
                    className="w-full p-3 rounded-2xl border border-hairline bg-surface focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                <div>
                  <label
                    htmlFor="modal-confirm-pw"
                    className="block font-bold text-ink-secondary mb-1"
                  >
                    ยืนยันรหัสผ่านใหม่ *
                  </label>
                  <input
                    id="modal-confirm-pw"
                    type={showPasswords ? "text" : "password"}
                    required
                    minLength={MIN_PASSWORD_LENGTH}
                    maxLength={MAX_PASSWORD_LENGTH}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="กรอกรหัสผ่านใหม่อีกครั้ง"
                    className="w-full p-3 rounded-2xl border border-hairline bg-surface focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>

              <PasswordStrengthMeter
                password={newPassword}
                confirmPassword={confirmPassword}
                studentCode={identifierForPolicy}
              />

              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-relaxed">
                เมื่อเปลี่ยนรหัสผ่านสำเร็จ ระบบจะออกจากระบบทุกอุปกรณ์และให้คุณเข้าสู่ระบบใหม่ด้วยรหัสผ่านใหม่ทันที
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-hairline">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={onClose}
                  className="px-4 py-2 rounded-full font-semibold text-ink-secondary bg-surface hover:bg-surface-tonal border border-hairline transition"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="px-5 py-2 rounded-full font-bold text-white bg-primary hover:bg-primary-hover disabled:opacity-50 inline-flex items-center gap-1.5 shadow-xs transition"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    {isPending ? "กำลังบันทึก..." : "บันทึกรหัสผ่านใหม่"}
                  </span>
                </button>
              </div>
            </form>
          ) : otpStep === 1 ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-canvas border border-hairline space-y-2">
                <div className="flex items-center gap-2 font-bold text-ink">
                  <Mail className="w-4 h-4 text-primary shrink-0" />
                  <span>ส่งรหัสยืนยัน OTP ไปยังอีเมลสถานศึกษาของคุณ</span>
                </div>
                <p className="text-ink-secondary leading-relaxed">
                  ระบบจะส่งรหัส OTP 6 หลักไปยัง{" "}
                  <strong className="font-mono text-ink">
                    {targetEmail || studentEmail}
                  </strong>{" "}
                  เพื่อใช้ตั้งรหัสผ่านใหม่โดยไม่ต้องกรอกรหัสผ่านเดิม
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-hairline">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => {
                    setMode("CURRENT");
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full font-semibold text-ink-secondary bg-surface hover:bg-surface-tonal border border-hairline transition"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>กลับไปใช้รหัสผ่านปัจจุบัน</span>
                </button>

                <button
                  type="button"
                  disabled={isPending || cooldown > 0}
                  onClick={handleRequestOtp}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full font-bold text-white bg-primary hover:bg-primary-hover disabled:opacity-50 shadow-xs transition"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {isPending
                      ? "กำลังส่งรหัส OTP..."
                      : cooldown > 0
                      ? `รอส่งอีกครั้งใน ${cooldown} วินาที`
                      : "ส่งรหัส OTP ไปยังอีเมลวิทยาลัย"}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleVerifyOtpReset} className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-canvas border border-hairline space-y-1">
                <div className="flex items-center gap-2 font-bold text-ink">
                  <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
                  <span>ตรวจสอบรหัส OTP ในกล่องจดหมายของท่าน</span>
                </div>
                <p className="text-ink-secondary">
                  ส่งไปยังอีเมล:{" "}
                  <strong className="font-mono text-ink">{targetEmail}</strong>
                </p>
                {devHint && (
                  <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5 mt-1">
                    โหมดทดสอบในเครื่อง: ดูรหัส OTP 6 หลักได้ใน terminal ของเซิร์ฟเวอร์
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="modal-otp-code"
                    className="font-bold text-ink-secondary"
                  >
                    รหัสยืนยัน OTP 6 หลัก *
                  </label>
                  <button
                    type="button"
                    disabled={isPending || cooldown > 0}
                    onClick={handleRequestOtp}
                    className="font-bold text-primary hover:underline disabled:text-ink-muted disabled:no-underline cursor-pointer"
                  >
                    {cooldown > 0
                      ? `ส่งรหัส OTP อีกครั้งได้ใน ${cooldown} วินาที`
                      : "ส่งรหัส OTP อีกครั้ง"}
                  </button>
                </div>
                <input
                  id="modal-otp-code"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  autoFocus
                  value={otp}
                  onChange={(e) =>
                    setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="กรอกตัวเลข 6 หลัก"
                  className="w-full p-3 rounded-2xl border border-hairline bg-surface font-mono text-center text-lg font-bold tracking-[0.4em] focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="modal-otp-new-pw"
                    className="block font-bold text-ink-secondary mb-1"
                  >
                    รหัสผ่านใหม่ *
                  </label>
                  <div className="relative">
                    <input
                      id="modal-otp-new-pw"
                      type={showPasswords ? "text" : "password"}
                      required
                      minLength={MIN_PASSWORD_LENGTH}
                      maxLength={MAX_PASSWORD_LENGTH}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="อย่างน้อย 8 ตัวอักษร"
                      className="w-full p-3 pr-10 rounded-2xl border border-hairline bg-surface focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasswords((v) => !v)}
                      aria-label={showPasswords ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                      className="absolute right-3 top-3 text-ink-muted hover:text-ink"
                    >
                      {showPasswords ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="modal-otp-confirm-pw"
                    className="block font-bold text-ink-secondary mb-1"
                  >
                    ยืนยันรหัสผ่านใหม่ *
                  </label>
                  <input
                    id="modal-otp-confirm-pw"
                    type={showPasswords ? "text" : "password"}
                    required
                    minLength={MIN_PASSWORD_LENGTH}
                    maxLength={MAX_PASSWORD_LENGTH}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="กรอกรหัสผ่านใหม่อีกครั้ง"
                    className="w-full p-3 rounded-2xl border border-hairline bg-surface focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>

              <PasswordStrengthMeter
                password={newPassword}
                confirmPassword={confirmPassword}
                studentCode={identifierForPolicy}
              />

              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-relaxed">
                เมื่อยืนยันสำเร็จ ระบบจะออกจากระบบทุกอุปกรณ์และให้คุณเข้าสู่ระบบใหม่ด้วยรหัสผ่านใหม่ทันที
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-hairline">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => {
                    setMode("CURRENT");
                    setOtpStep(1);
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full font-semibold text-ink-secondary bg-surface hover:bg-surface-tonal border border-hairline transition"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>กลับไปใช้รหัสเดิม</span>
                </button>

                <button
                  type="submit"
                  disabled={isPending || otp.length !== 6}
                  className="px-5 py-2 rounded-full font-bold text-white bg-primary hover:bg-primary-hover disabled:opacity-50 inline-flex items-center gap-1.5 shadow-xs transition"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    {isPending ? "กำลังบันทึก..." : "ยืนยัน OTP และเปลี่ยนรหัสผ่าน"}
                  </span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
