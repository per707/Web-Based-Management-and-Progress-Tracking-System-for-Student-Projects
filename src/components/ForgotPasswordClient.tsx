"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import {
  requestPasswordResetOtpAction,
  verifyPasswordResetOtpAction,
} from "@/actions/registrationActions";
import {
  INSTITUTIONAL_EMAIL_DOMAIN,
  parseStudentCode,
} from "@/lib/studentCode";
import { validatePasswordPolicy } from "@/lib/passwordPolicy";
import { OtpSixDigitInput } from "@/components/OtpSixDigitInput";
import { PasswordStrengthMeter } from "@/components/PasswordStrengthMeter";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  Mail,
  Pencil,
  ShieldCheck,
} from "lucide-react";

export function ForgotPasswordClient() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [navDirection, setNavDirection] = useState<"forward" | "backward" | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [studentCodeError, setStudentCodeError] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const [studentCode, setStudentCode] = useState("");
  const [targetEmail, setTargetEmail] = useState("");
  const [devHint, setDevHint] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordFieldActive, setPasswordFieldActive] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const parsedPreview =
    studentCode.length === 11 ? parseStudentCode(studentCode) : null;

  const clearAllErrors = () => {
    setErrorMsg(null);
    setStudentCodeError(null);
    setOtpError(null);
    setPasswordError(null);
  };

  const handleRequestResetOtp = (e?: React.FormEvent) => {
    e?.preventDefault();
    clearAllErrors();
    setInfoMsg(null);

    const parsed = parseStudentCode(studentCode);
    if (!parsed.ok) {
      setStudentCodeError(parsed.error);
      return;
    }

    const fd = new FormData();
    fd.append("studentCode", studentCode);

    startTransition(async () => {
      const res = await requestPasswordResetOtpAction(fd);
      if (res?.error) {
        setErrorMsg(res.error);
        return;
      }
      if (res?.success) {
        setTargetEmail(res.email || `${studentCode}@${INSTITUTIONAL_EMAIL_DOMAIN}`);
        setDevHint(Boolean(res.devHint));
        setCooldown(res.cooldownSeconds ?? 60);
        if (step === 1) {
          setNavDirection("forward");
          setStep(2);
          setOtp("");
        } else {
          setInfoMsg(
            `หากพบบัญชีนักศึกษา ระบบได้ส่งรหัส OTP ใหม่ไปยัง ${res.email} แล้ว`
          );
        }
      }
    });
  };

  const handleBackToStep1 = () => {
    clearAllErrors();
    setInfoMsg(null);
    setNavDirection("backward");
    setStep(1);
  };

  const handleVerifyReset = (e: React.FormEvent) => {
    e.preventDefault();
    clearAllErrors();
    setInfoMsg(null);

    if (!/^\d{6}$/.test(otp)) {
      setOtpError("กรุณากรอกรหัส OTP ตัวเลข 6 หลักให้ครบถ้วน");
      return;
    }

    const pwErr = validatePasswordPolicy(
      newPassword,
      confirmPassword,
      studentCode
    );
    if (pwErr) {
      setPasswordFieldActive(true);
      setPasswordError(pwErr);
      return;
    }

    const fd = new FormData();
    fd.append("studentCode", studentCode);
    fd.append("otp", otp);
    fd.append("newPassword", newPassword);
    fd.append("confirmPassword", confirmPassword);

    startTransition(async () => {
      const res = await verifyPasswordResetOtpAction(fd);
      if (res?.error) {
        if (res.error.includes("รหัส OTP")) {
          setOtpError(res.error);
        } else {
          setErrorMsg(res.error);
        }
        return;
      }
      if (res?.success) {
        setNavDirection("forward");
        setStep(3);
      }
    });
  };

  const stepAnimationClass =
    navDirection === "forward"
      ? "animate-axis-forward"
      : navDirection === "backward"
      ? "animate-axis-backward"
      : "";

  if (step === 3) {
    return (
      <div className="animate-axis-forward space-y-5 text-center py-2">
        <div className="w-14 h-14 rounded-2xl bg-status-success-bg text-status-success-fg flex items-center justify-center mx-auto border border-emerald-200">
          <CheckCircle2 className="w-7 h-7" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-ink">ตั้งรหัสผ่านใหม่เรียบร้อยแล้ว</h2>
          <p className="text-xs text-ink-muted leading-relaxed">
            ระบบออกจากระบบทุกอุปกรณ์เพื่อความปลอดภัย กรุณาใช้รหัสนักศึกษา{" "}
            <strong className="font-mono text-ink">{studentCode}</strong> และรหัสผ่านใหม่เข้าสู่ระบบ
          </p>
        </div>
        <Link
          href="/login?pwChanged=1"
          className="inline-flex items-center justify-center w-full py-3 rounded-full font-bold text-xs sm:text-sm text-white bg-primary hover:bg-primary-hover active:scale-[0.98] transition shadow-sm"
        >
          ไปหน้าเข้าสู่ระบบ
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Compact 2-Step Stepper */}
      <div className="grid grid-cols-2 gap-2 text-[11px] sm:text-xs">
        <div
          className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-2xl font-semibold text-center leading-tight transition-colors ${
            step === 1
              ? "bg-primary text-white shadow-xs"
              : "bg-status-success-bg text-status-success-fg border border-emerald-200"
          }`}
        >
          {step === 2 && <Check className="w-3.5 h-3.5 shrink-0" />}
          <span className="truncate">1. ระบุรหัสและรับ OTP</span>
        </div>

        <div
          className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-2xl font-semibold text-center leading-tight transition-colors ${
            step === 2
              ? "bg-primary text-white shadow-xs"
              : "bg-canvas text-ink-muted border border-hairline"
          }`}
        >
          <span className="truncate">2. ยืนยัน OTP และตั้งรหัสใหม่</span>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-status-danger-bg border border-rose-200 text-xs text-status-danger-fg flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="font-medium leading-relaxed">{errorMsg}</span>
        </div>
      )}

      {infoMsg && (
        <div className="p-3.5 rounded-2xl bg-status-success-bg border border-emerald-200 text-xs text-status-success-fg flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="font-medium leading-relaxed">{infoMsg}</span>
        </div>
      )}

      <div className="overflow-hidden">
        <div key={step} className={stepAnimationClass}>
          {step === 1 ? (
            <form onSubmit={handleRequestResetOtp} className="space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="fp-student-code"
                    className="text-xs font-bold text-ink-secondary"
                  >
                    รหัสนักศึกษา 11 หลัก *
                  </label>
                  <span className="text-[11px] text-ink-muted tabular-nums">
                    {studentCode.length}/11 หลัก
                  </span>
                </div>
                <div className="relative">
                  <input
                    id="fp-student-code"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{11}"
                    maxLength={11}
                    required
                    value={studentCode}
                    onChange={(e) => {
                      setStudentCode(e.target.value.replace(/\D/g, "").slice(0, 11));
                      if (studentCodeError) setStudentCodeError(null);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="กรอกรหัสนักศึกษาตัวเลข 11 หลัก"
                    className={`w-full text-xs sm:text-sm p-3 pl-10 rounded-2xl border bg-surface font-mono tracking-wider focus:outline-none focus:ring-2 transition ${
                      studentCodeError || (parsedPreview && !parsedPreview.ok)
                        ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
                        : "border-hairline focus:border-primary focus:ring-primary/20"
                    }`}
                  />
                  <GraduationCap className="w-4 h-4 text-ink-muted absolute left-3.5 top-3.5" />
                </div>

                {(studentCodeError || (parsedPreview && !parsedPreview.ok)) && (
                  <p className="mt-1.5 text-[11px] font-semibold text-status-danger-fg leading-relaxed">
                    {studentCodeError ||
                      (parsedPreview && !parsedPreview.ok ? parsedPreview.error : "")}
                  </p>
                )}

                {/* Animated Tonal Summary Card */}
                <div
                  className={`grid transition-[grid-template-rows,opacity,margin] duration-200 ease-out ${
                    parsedPreview?.ok
                      ? "grid-rows-[1fr] opacity-100 mt-2.5"
                      : "grid-rows-[0fr] opacity-0 mt-0"
                  }`}
                >
                  <div className="overflow-hidden">
                    {parsedPreview?.ok && (
                      <div className="p-3.5 rounded-2xl bg-primary-container border border-emerald-200/80 text-xs text-on-primary-container space-y-2">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold">
                          <span>ปีเข้าเรียน: 25{parsedPreview.data.entryYear}</span>
                          <span>
                            ระดับชั้น:{" "}
                            {parsedPreview.data.programLevel === "PVC"
                              ? "ปวช."
                              : "ปวส."}
                          </span>
                          <span>หลักสูตร: {parsedPreview.data.curriculumCode}</span>
                          <span>ห้อง: {parsedPreview.data.classroom}</span>
                        </div>

                        <div className="pt-2 border-t border-emerald-200/70 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Mail className="w-3.5 h-3.5 text-primary shrink-0" />
                            <span className="font-mono text-[11px] sm:text-xs font-bold truncate select-all">
                              {parsedPreview.data.institutionalEmail}
                            </span>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-full bg-surface border border-emerald-200 text-[10px] font-bold text-primary shrink-0">
                            @{INSTITUTIONAL_EMAIL_DOMAIN}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={isPending || studentCode.length !== 11}
                className="w-full py-3 rounded-full font-bold text-xs sm:text-sm text-white bg-primary hover:bg-primary-hover active:scale-[0.98] disabled:opacity-60 transition shadow-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>
                  {isPending
                    ? "กำลังส่งรหัส OTP..."
                    : "ส่งรหัส OTP ไปยังอีเมลวิทยาลัย"}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyReset} className="space-y-4">
              {/* Verified Email Summary Card + Edit button */}
              <div className="p-3.5 rounded-2xl bg-primary-container/60 border border-emerald-200/80 text-xs space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-1.5 font-bold text-on-primary-container">
                      <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
                      <span>ส่งรหัส OTP ไปยังอีเมลวิทยาลัย</span>
                    </div>
                    <p className="font-mono font-bold text-ink truncate select-all">
                      {targetEmail}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isPending}
                    onClick={handleBackToStep1}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-surface hover:bg-surface-tonal text-[11px] font-bold text-primary border border-emerald-200 transition shrink-0 cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>แก้ไข</span>
                  </button>
                </div>

                {devHint && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5">
                    โหมดทดสอบในเครื่อง: ดูรหัส OTP 6 หลักได้ใน terminal ของเซิร์ฟเวอร์
                  </p>
                )}
              </div>

              {/* 6-Box OTP Input + Resend Countdown */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-ink-secondary">
                    รหัสยืนยัน OTP 6 หลัก *
                  </label>
                  <button
                    type="button"
                    disabled={isPending || cooldown > 0}
                    onClick={() => handleRequestResetOtp()}
                    className="text-[11px] font-bold text-primary hover:underline disabled:text-ink-muted disabled:no-underline cursor-pointer"
                  >
                    {cooldown > 0
                      ? `ส่งรหัสอีกครั้ง (${cooldown} วิ)`
                      : "ส่งรหัสอีกครั้ง"}
                  </button>
                </div>

                <OtpSixDigitInput
                  value={otp}
                  onChange={(nextOtp) => {
                    setOtp(nextOtp);
                    if (otpError) setOtpError(null);
                  }}
                  disabled={isPending}
                  hasError={Boolean(otpError)}
                  autoFocus
                />

                {otpError && (
                  <p className="text-[11px] font-semibold text-status-danger-fg leading-relaxed">
                    {otpError}
                  </p>
                )}
              </div>

              {/* New Password & Confirm Password */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="fp-new-password"
                    className="block text-xs font-bold text-ink-secondary mb-1"
                  >
                    รหัสผ่านใหม่ *
                  </label>
                  <div className="relative">
                    <input
                      id="fp-new-password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={8}
                      maxLength={72}
                      value={newPassword}
                      onFocus={() => setPasswordFieldActive(true)}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        if (passwordError) setPasswordError(null);
                      }}
                      placeholder="อย่างน้อย 8 ตัวอักษร"
                      className={`w-full text-xs sm:text-sm p-3 pl-10 pr-10 rounded-2xl border bg-surface focus:outline-none focus:ring-2 transition ${
                        passwordError
                          ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
                          : "border-hairline focus:border-primary focus:ring-primary/20"
                      }`}
                    />
                    <Lock className="w-4 h-4 text-ink-muted absolute left-3.5 top-3.5" />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                      className="absolute right-3 top-3 text-ink-muted hover:text-ink cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="fp-confirm-password"
                    className="block text-xs font-bold text-ink-secondary mb-1"
                  >
                    ยืนยันรหัสผ่านใหม่ *
                  </label>
                  <div className="relative">
                    <input
                      id="fp-confirm-password"
                      type={showConfirmPassword ? "text" : "password"}
                      required
                      minLength={8}
                      maxLength={72}
                      value={confirmPassword}
                      onFocus={() => setPasswordFieldActive(true)}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (passwordError) setPasswordError(null);
                      }}
                      placeholder="กรอกรหัสผ่านอีกครั้ง"
                      className={`w-full text-xs sm:text-sm p-3 pl-10 pr-10 rounded-2xl border bg-surface focus:outline-none focus:ring-2 transition ${
                        passwordError
                          ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
                          : "border-hairline focus:border-primary focus:ring-primary/20"
                      }`}
                    />
                    <Lock className="w-4 h-4 text-ink-muted absolute left-3.5 top-3.5" />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={
                        showConfirmPassword
                          ? "ซ่อนยืนยันรหัสผ่าน"
                          : "แสดงยืนยันรหัสผ่าน"
                      }
                      className="absolute right-3 top-3 text-ink-muted hover:text-ink cursor-pointer"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {passwordError && (
                <p className="text-[11px] font-semibold text-status-danger-fg leading-relaxed">
                  {passwordError}
                </p>
              )}

              <PasswordStrengthMeter
                password={newPassword}
                confirmPassword={confirmPassword}
                studentCode={studentCode}
                progressive
                isActive={passwordFieldActive}
              />

              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-2xl px-3 py-2 leading-relaxed">
                เมื่อตั้งรหัสผ่านใหม่สำเร็จ ระบบจะออกจากระบบทุกอุปกรณ์เพื่อความปลอดภัย
              </p>

              <button
                type="submit"
                disabled={isPending || otp.length !== 6}
                className="w-full py-3 rounded-full font-bold text-xs sm:text-sm text-white bg-primary hover:bg-primary-hover active:scale-[0.98] disabled:opacity-60 transition shadow-sm cursor-pointer"
              >
                {isPending ? "กำลังบันทึกรหัสผ่านใหม่..." : "ยืนยัน OTP และตั้งรหัสผ่านใหม่"}
              </button>
            </form>
          )}
        </div>
      </div>

      <div className="pt-4 border-t border-hairline text-center text-xs text-ink-muted">
        <Link href="/login" className="font-bold text-primary hover:underline">
          กลับไปหน้าเข้าสู่ระบบ
        </Link>
      </div>
    </div>
  );
}
