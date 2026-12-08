"use client";

import React, { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import {
  requestRegistrationOtpAction,
  verifyRegistrationOtpAction,
} from "@/actions/registrationActions";
import {
  INSTITUTIONAL_EMAIL_DOMAIN,
  JOIN_CODE_MAX_LENGTH,
  parseStudentCode,
  validateJoinCodeFormat,
} from "@/lib/studentCode";
import { validatePasswordPolicy } from "@/lib/passwordPolicy";
import {
  MAX_FIRST_NAME_LENGTH,
  MAX_LAST_NAME_LENGTH,
  composeAndValidateThaiName,
} from "@/lib/profileValidation";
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
  KeyRound,
  Lock,
  Mail,
  Pencil,
  ShieldCheck,
  User,
} from "lucide-react";

const TITLE_PREFIXES = ["นาย", "นางสาว", "นาง"] as const;

export function RegisterStudentClient() {
  const [step, setStep] = useState<1 | 2>(1);
  const [navDirection, setNavDirection] = useState<"forward" | "backward" | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  // Banner & per-field inline errors
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [studentCodeError, setStudentCodeError] = useState<string | null>(null);
  const [joinCodeError, setJoinCodeError] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [firstNameError, setFirstNameError] = useState<string | null>(null);
  const [lastNameError, setLastNameError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Step 1 fields
  const [studentCode, setStudentCode] = useState("");
  const [joinCode, setJoinCode] = useState("");

  // Step 2 fields
  const [otp, setOtp] = useState("");
  const [prefix, setPrefix] = useState<string>("นาย");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordFieldActive, setPasswordFieldActive] = useState(false);

  // Verified server metadata from Step 1
  const [targetEmail, setTargetEmail] = useState("");
  const [matchedTrackLabel, setMatchedTrackLabel] = useState("");
  const [devHint, setDevHint] = useState(false);
  const [cooldown, setCooldown] = useState(0);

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
    setJoinCodeError(null);
    setOtpError(null);
    setFirstNameError(null);
    setLastNameError(null);
    setPasswordError(null);
  };

  const handleRequestOtp = (e?: React.FormEvent) => {
    e?.preventDefault();
    clearAllErrors();
    setInfoMsg(null);

    const parsed = parseStudentCode(studentCode);
    if (!parsed.ok) {
      setStudentCodeError(parsed.error);
      return;
    }

    const joinErr = validateJoinCodeFormat(joinCode);
    if (joinErr) {
      setJoinCodeError(joinErr);
      return;
    }

    const fd = new FormData();
    fd.append("studentCode", studentCode);
    fd.append("joinCode", joinCode);

    startTransition(async () => {
      const res = await requestRegistrationOtpAction(fd);
      if (res?.error) {
        if (res.field === "studentCode") {
          setStudentCodeError(res.error);
        } else if (res.field === "joinCode") {
          setJoinCodeError(res.error);
        } else {
          setErrorMsg(res.error);
        }
        return;
      }

      if (res?.success) {
        if (res.joinCode) {
          setJoinCode(res.joinCode);
        }
        setTargetEmail(res.email || `${studentCode}@${INSTITUTIONAL_EMAIL_DOMAIN}`);
        setMatchedTrackLabel(res.trackLabel || "");
        setDevHint(Boolean(res.devHint));
        setCooldown(res.cooldownSeconds ?? 60);
        if (step === 1) {
          setNavDirection("forward");
          setStep(2);
          setOtp("");
        } else {
          setInfoMsg(`ส่งรหัส OTP ใหม่ไปยัง ${res.email} เรียบร้อยแล้ว`);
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

  const handleVerifyAndRegister = (e: React.FormEvent) => {
    e.preventDefault();
    clearAllErrors();
    setInfoMsg(null);

    if (!/^\d{6}$/.test(otp)) {
      setOtpError("กรุณากรอกรหัส OTP ตัวเลข 6 หลักให้ครบถ้วน");
      return;
    }

    const nameRes = composeAndValidateThaiName({
      prefix,
      firstName,
      lastName,
    });
    if (!nameRes.ok) {
      if (nameRes.field === "firstName") {
        setFirstNameError(nameRes.error);
      } else {
        setLastNameError(nameRes.error);
      }
      return;
    }

    const pwErr = validatePasswordPolicy(password, confirmPassword, studentCode);
    if (pwErr) {
      setPasswordFieldActive(true);
      setPasswordError(pwErr);
      return;
    }

    const fd = new FormData();
    fd.append("studentCode", studentCode);
    fd.append("joinCode", joinCode);
    fd.append("fullName", nameRes.normalized);
    fd.append("password", password);
    fd.append("confirmPassword", confirmPassword);
    fd.append("otp", otp);

    startTransition(async () => {
      const res = await verifyRegistrationOtpAction(fd);
      if (res?.error) {
        if (res.field === "otp") {
          setOtpError(res.error);
        } else if (res.field === "fullName") {
          setFirstNameError(res.error);
        } else if (res.field === "password") {
          setPasswordFieldActive(true);
          setPasswordError(res.error);
        } else {
          setErrorMsg(res.error);
        }
      }
    });
  };

  const stepAnimationClass =
    navDirection === "forward"
      ? "animate-axis-forward"
      : navDirection === "backward"
      ? "animate-axis-backward"
      : "";

  return (
    <div className="space-y-5">
      {/* Compact 2-Step Stepper (responsive on narrow mobile) */}
      <div className="grid grid-cols-2 gap-2 text-[11px] sm:text-xs">
        <div
          className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-2xl font-semibold text-center leading-tight transition-colors ${
            step === 1
              ? "bg-primary text-white shadow-xs"
              : "bg-status-success-bg text-status-success-fg border border-emerald-200"
          }`}
        >
          {step === 2 && <Check className="w-3.5 h-3.5 shrink-0" />}
          <span className="truncate">1. ตรวจสอบสิทธิ์และรับ OTP</span>
        </div>

        <div
          className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-2xl font-semibold text-center leading-tight transition-colors ${
            step === 2
              ? "bg-primary text-white shadow-xs"
              : "bg-canvas text-ink-muted border border-hairline"
          }`}
        >
          <span className="truncate">2. ยืนยัน OTP และสร้างบัญชี</span>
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

      {/* Animated Step Container */}
      <div className="overflow-hidden">
        <div key={step} className={stepAnimationClass}>
          {step === 1 ? (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              {/* Field 1: 11-digit Student ID + Animated Tonal Summary Card */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="reg-student-code"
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
                    id="reg-student-code"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{11}"
                    maxLength={11}
                    required
                    value={studentCode}
                    onChange={(e) => {
                      const digitsOnly = e.target.value
                        .replace(/\D/g, "")
                        .slice(0, 11);
                      setStudentCode(digitsOnly);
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

                {/* Animated Tonal Summary Card (Replaces locked email input) */}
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

              {/* Field 2: Class Join Code */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="reg-join-code"
                    className="block text-xs font-bold text-ink-secondary"
                  >
                    รหัสเข้าห้องเรียน *
                  </label>
                  <span className="text-[11px] font-mono text-ink-muted">
                    {joinCode.length}/{JOIN_CODE_MAX_LENGTH}
                  </span>
                </div>
                <div className="relative">
                  <input
                    id="reg-join-code"
                    type="text"
                    maxLength={JOIN_CODE_MAX_LENGTH}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    required
                    value={joinCode}
                    onChange={(e) => {
                      setJoinCode(e.target.value);
                      if (joinCodeError) setJoinCodeError(null);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="กรอกรหัสเข้าห้องเรียนที่ได้รับจากอาจารย์ประจำวิชา"
                    className={`w-full text-xs sm:text-sm p-3 pl-10 rounded-2xl border bg-surface font-mono tracking-wider focus:outline-none focus:ring-2 transition ${
                      joinCodeError ||
                      (joinCode.length > 0 && /[^A-Za-z0-9]/.test(joinCode))
                        ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
                        : "border-hairline focus:border-primary focus:ring-primary/20"
                    }`}
                  />
                  <KeyRound className="w-4 h-4 text-ink-muted absolute left-3.5 top-3.5" />
                </div>

                {joinCodeError ? (
                  <p className="mt-1.5 text-[11px] font-semibold text-status-danger-fg leading-relaxed">
                    {joinCodeError}
                  </p>
                ) : joinCode.length > 0 && /[^A-Za-z0-9]/.test(joinCode) ? (
                  <p className="mt-1.5 text-[11px] font-semibold text-status-danger-fg leading-relaxed">
                    รหัสเข้าห้องเรียนต้องใช้เฉพาะตัวอักษรภาษาอังกฤษ (A–Z, a–z) และตัวเลข (0–9) เท่านั้น ห้ามมีช่องว่าง ขีด หรืออักขระพิเศษ
                  </p>
                ) : (
                  <p className="text-[11px] text-ink-muted mt-1">
                    ใช้เฉพาะตัวอักษรภาษาอังกฤษ (A–Z, a–z) และตัวเลข (0–9) ความยาว 6–16 ตัวอักษร • แยกตัวพิมพ์ใหญ่–เล็ก
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={isPending}
                className="w-full py-3 rounded-full font-bold text-xs sm:text-sm text-white bg-primary hover:bg-primary-hover active:scale-[0.98] disabled:opacity-60 transition shadow-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>
                  {isPending
                    ? "กำลังตรวจสอบสิทธิ์และส่ง OTP..."
                    : "ส่งรหัส OTP ไปยังอีเมลวิทยาลัย"}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyAndRegister} className="space-y-4">
              {/* Compact Verified Info Summary Card + Edit button */}
              <div className="p-3.5 rounded-2xl bg-primary-container/60 border border-emerald-200/80 text-xs space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-1.5 font-bold text-on-primary-container">
                      <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
                      <span>ตรวจสอบสิทธิ์ผ่านแล้ว — ส่ง OTP ไปยัง</span>
                    </div>
                    <p className="font-mono font-bold text-ink truncate select-all">
                      {targetEmail}
                    </p>
                    <p className="text-[11px] text-ink-secondary">
                      รหัสห้อง:{" "}
                      <span className="font-mono font-bold text-ink">
                        {joinCode}
                      </span>
                      {matchedTrackLabel ? ` • ${matchedTrackLabel}` : ""}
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
                    onClick={() => handleRequestOtp()}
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

              {/* Prefix + Split First Name & Last Name */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-6">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor="reg-first-name"
                      className="text-xs font-bold text-ink-secondary"
                    >
                      คำนำหน้าและชื่อจริง *
                    </label>
                    <span className="text-[11px] text-ink-muted tabular-nums">
                      {firstName.length}/{MAX_FIRST_NAME_LENGTH}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <select
                      value={prefix}
                      onChange={(e) => setPrefix(e.target.value)}
                      aria-label="คำนำหน้าชื่อ"
                      className="p-3 rounded-2xl border border-hairline bg-surface text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary shrink-0"
                    >
                      {TITLE_PREFIXES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                    <div className="relative flex-1 min-w-0">
                      <input
                        id="reg-first-name"
                        type="text"
                        required
                        maxLength={MAX_FIRST_NAME_LENGTH}
                        value={firstName}
                        onChange={(e) => {
                          setFirstName(e.target.value);
                          if (firstNameError) setFirstNameError(null);
                        }}
                        placeholder="เช่น กิตติพงศ์"
                        className={`w-full text-xs sm:text-sm p-3 pl-10 rounded-2xl border bg-surface focus:outline-none focus:ring-2 transition ${
                          firstNameError
                            ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
                            : "border-hairline focus:border-primary focus:ring-primary/20"
                        }`}
                      />
                      <User className="w-4 h-4 text-ink-muted absolute left-3.5 top-3.5" />
                    </div>
                  </div>
                  {firstNameError && (
                    <p className="mt-1.5 text-[11px] font-semibold text-status-danger-fg leading-relaxed">
                      {firstNameError}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-6">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor="reg-last-name"
                      className="text-xs font-bold text-ink-secondary"
                    >
                      นามสกุล *
                    </label>
                    <span className="text-[11px] text-ink-muted tabular-nums">
                      {lastName.length}/{MAX_LAST_NAME_LENGTH}
                    </span>
                  </div>
                  <input
                    id="reg-last-name"
                    type="text"
                    required
                    maxLength={MAX_LAST_NAME_LENGTH}
                    value={lastName}
                    onChange={(e) => {
                      setLastName(e.target.value);
                      if (lastNameError) setLastNameError(null);
                    }}
                    placeholder="เช่น ใจดี หรือ ณ อุบล"
                    className={`w-full text-xs sm:text-sm p-3 rounded-2xl border bg-surface focus:outline-none focus:ring-2 transition ${
                      lastNameError
                        ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
                        : "border-hairline focus:border-primary focus:ring-primary/20"
                    }`}
                  />
                  {lastNameError && (
                    <p className="mt-1.5 text-[11px] font-semibold text-status-danger-fg leading-relaxed">
                      {lastNameError}
                    </p>
                  )}
                </div>
              </div>

              {/* Password & Confirm Password */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="reg-password"
                    className="block text-xs font-bold text-ink-secondary mb-1"
                  >
                    รหัสผ่าน *
                  </label>
                  <div className="relative">
                    <input
                      id="reg-password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={8}
                      maxLength={72}
                      value={password}
                      onFocus={() => setPasswordFieldActive(true)}
                      onChange={(e) => {
                        setPassword(e.target.value);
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
                    htmlFor="reg-confirm-password"
                    className="block text-xs font-bold text-ink-secondary mb-1"
                  >
                    ยืนยันรหัสผ่านอีกครั้ง *
                  </label>
                  <div className="relative">
                    <input
                      id="reg-confirm-password"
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

              {/* Progressive Disclosure Password Strength Meter */}
              <PasswordStrengthMeter
                password={password}
                confirmPassword={confirmPassword}
                studentCode={studentCode}
                progressive
                isActive={passwordFieldActive}
              />

              <button
                type="submit"
                disabled={isPending || otp.length !== 6}
                className="w-full py-3 rounded-full font-bold text-xs sm:text-sm text-white bg-primary hover:bg-primary-hover active:scale-[0.98] disabled:opacity-60 transition shadow-sm cursor-pointer"
              >
                {isPending ? "กำลังสร้างบัญชีและเข้าสู่ระบบ..." : "ยืนยันและสร้างบัญชี"}
              </button>
            </form>
          )}
        </div>
      </div>

      <div className="pt-4 border-t border-hairline text-center text-xs text-ink-muted">
        มีบัญชีอยู่แล้ว?{" "}
        <Link href="/login" className="font-bold text-primary hover:underline">
          กลับไปหน้าเข้าสู่ระบบ
        </Link>
      </div>
    </div>
  );
}
