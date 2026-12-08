"use client";

import React, { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  BadgeCheck,
  Camera,
  CheckCircle2,
  GraduationCap,
  KeyRound,
  Lock,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  Save,
  ShieldCheck,
  Trash2,
  User,
  X,
} from "lucide-react";
import { updateOwnProfileAction } from "@/actions/profileActions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EnrollNewTermBox } from "@/components/EnrollNewTermBox";
import { getMajorLabel, getProgramLevelLabel } from "@/lib/permissions";
import {
  MAX_FIRST_NAME_LENGTH,
  MAX_LAST_NAME_LENGTH,
  MAX_LINE_ID_LENGTH,
  MAX_PHONE_LENGTH,
  PROFILE_TITLE_PREFIXES,
  composeAndValidateThaiName,
  splitThaiFullName,
  splitThaiNamePrefix,
} from "@/lib/profileValidation";
import { MAX_RAW_AVATAR_SELECT_BYTES } from "@/lib/avatarCropMath";

const AvatarCropperModal = dynamic(
  () =>
    import("@/components/AvatarCropperModal").then(
      (m) => m.AvatarCropperModal
    ),
  { ssr: false }
);

const ChangePasswordModal = dynamic(
  () =>
    import("@/components/ChangePasswordModal").then(
      (m) => m.ChangePasswordModal
    ),
  { ssr: false }
);

export interface StudentSettingsClientProps {
  initialName: string;
  username: string;
  studentCode: string | null;
  email: string | null;
  emailVerifiedAt: string | null;
  programLevel: string | null;
  majorCode: string | null;
  entryYear: string | null;
  classroom: string | null;
  initialAvatarUrl: string | null;
  initialPhone: string;
  initialLineId: string;
  enrolledTrackLabel: string | null;
  enrolledTermLabel: string | null;
  enrolledTermIsActive: boolean;
  instructorName: string | null;
  activeTermLabel: string | null;
  hasLockedGroup: boolean;
}

export function StudentSettingsClient({
  initialName,
  username,
  studentCode,
  email,
  emailVerifiedAt,
  programLevel,
  majorCode,
  entryYear,
  classroom,
  initialAvatarUrl,
  initialPhone,
  initialLineId,
  enrolledTrackLabel,
  enrolledTermLabel,
  enrolledTermIsActive,
  instructorName,
  activeTermLabel,
  hasLockedGroup,
}: StudentSettingsClientProps) {
  const router = useRouter();
  const [isPendingProfile, startProfileTransition] = useTransition();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [displayName, setDisplayName] = useState(initialName);
  const [savedPhone, setSavedPhone] = useState(initialPhone);
  const [savedLineId, setSavedLineId] = useState(initialLineId);

  // Avatar state
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialAvatarUrl);
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isDeletingAvatar, setIsDeletingAvatar] = useState(false);
  const [confirmDeleteAvatarOpen, setConfirmDeleteAvatarOpen] = useState(false);

  // Page-level feedback banner
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusSuccess, setStatusSuccess] = useState<string | null>(null);

  // Active modals
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [enrollModalOpen, setEnrollModalOpen] = useState(false);

  // Modal form fields
  const parsedCurrentName = splitThaiFullName(displayName);
  const [prefix, setPrefix] = useState<string>(parsedCurrentName.prefix);
  const [firstNameInput, setFirstNameInput] = useState<string>(
    parsedCurrentName.firstName
  );
  const [lastNameInput, setLastNameInput] = useState<string>(
    parsedCurrentName.lastName
  );
  const [phoneInput, setPhoneInput] = useState<string>(savedPhone);
  const [lineInput, setLineInput] = useState<string>(savedLineId);
  const [modalProfileError, setModalProfileError] = useState<string | null>(null);

  const canEnrollNewTerm =
    !hasLockedGroup && (!enrolledTrackLabel || !enrolledTermIsActive);

  const avatarInitial =
    (splitThaiNamePrefix(displayName).body || displayName || "น")
      .trim()
      .charAt(0)
      .toUpperCase() || "น";

  const openEditProfileModal = () => {
    const split = splitThaiFullName(displayName);
    setPrefix(split.prefix);
    setFirstNameInput(split.firstName);
    setLastNameInput(split.lastName);
    setPhoneInput(savedPhone);
    setLineInput(savedLineId);
    setModalProfileError(null);
    setEditProfileOpen(true);
  };

  // Lock body scroll & Escape for inline modals
  useEffect(() => {
    if (!editProfileOpen && !enrollModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isPendingProfile) {
        setEditProfileOpen(false);
        setEnrollModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [editProfileOpen, enrollModalOpen, isPendingProfile]);

  const handleAvatarSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (!file) return;
    setStatusError(null);
    setStatusSuccess(null);

    const isSupportedType =
      ["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      /\.(png|jpe?g|webp)$/i.test(file.name);
    if (!isSupportedType) {
      setStatusError("รองรับเฉพาะไฟล์รูปภาพ PNG, JPG หรือ WEBP เท่านั้น");
      return;
    }

    if (file.size > MAX_RAW_AVATAR_SELECT_BYTES) {
      setStatusError("ขนาดไฟล์รูปภาพต้นฉบับต้องไม่เกิน 10 MB");
      return;
    }

    setPendingAvatarFile(file);
  };

  const handleConfirmCroppedAvatar = async (
    croppedBlob: Blob,
    fileName: string
  ) => {
    setStatusError(null);
    setStatusSuccess(null);
    setIsUploadingAvatar(true);
    try {
      const fd = new FormData();
      fd.append("avatar", croppedBlob, fileName);
      const res = await fetch("/api/profile/avatar", {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.error || !data?.avatarUrl) {
        setStatusError(data?.error || "ไม่สามารถอัปโหลดรูปโปรไฟล์ได้");
        return;
      }
      setAvatarUrl(data.avatarUrl);
      setPendingAvatarFile(null);
      setStatusSuccess("อัปเดตรูปโปรไฟล์เรียบร้อยแล้ว");
      router.refresh();
    } catch {
      setStatusError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์");
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const executeDeleteAvatar = async () => {
    setConfirmDeleteAvatarOpen(false);
    setStatusError(null);
    setStatusSuccess(null);
    setIsDeletingAvatar(true);
    try {
      const res = await fetch("/api/profile/avatar", { method: "DELETE" });
      if (!res.ok) {
        setStatusError("ไม่สามารถลบรูปโปรไฟล์ได้");
        return;
      }
      setAvatarUrl(null);
      setStatusSuccess("ลบรูปโปรไฟล์เรียบร้อยแล้ว");
      router.refresh();
    } catch {
      setStatusError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์");
    } finally {
      setIsDeletingAvatar(false);
    }
  };

  const handleSaveProfile = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setModalProfileError(null);
    setStatusError(null);
    setStatusSuccess(null);

    const nameRes = composeAndValidateThaiName({
      prefix,
      firstName: firstNameInput,
      lastName: lastNameInput,
    });
    if (!nameRes.ok) {
      setModalProfileError(nameRes.error);
      return;
    }

    const fd = new FormData();
    fd.set("prefix", prefix);
    fd.set("firstName", nameRes.firstName);
    fd.set("lastName", nameRes.lastName);
    fd.set("phone", phoneInput);
    fd.set("lineId", lineInput);

    startProfileTransition(async () => {
      const res = await updateOwnProfileAction(fd);
      if (res?.error) {
        setModalProfileError(res.error);
        return;
      }
      if (res?.name) setDisplayName(res.name);
      setSavedPhone(res?.phone ?? "");
      setSavedLineId(res?.lineId ?? "");
      setEditProfileOpen(false);
      setStatusSuccess("บันทึกข้อมูลส่วนตัวและช่องทางติดต่อเรียบร้อยแล้ว");
      router.refresh();
    });
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <ConfirmDialog
        open={confirmDeleteAvatarOpen}
        title="ยืนยันลบรูปโปรไฟล์"
        description="ต้องการลบรูปโปรไฟล์ปัจจุบันและกลับไปแสดงอักษรย่อแทนใช่หรือไม่?"
        confirmLabel="ยืนยันลบรูป"
        variant="danger"
        loading={isDeletingAvatar}
        onConfirm={executeDeleteAvatar}
        onCancel={() => setConfirmDeleteAvatarOpen(false)}
      />

      <AvatarCropperModal
        open={Boolean(pendingAvatarFile)}
        file={pendingAvatarFile}
        uploading={isUploadingAvatar}
        onCancel={() => setPendingAvatarFile(null)}
        onPickAnother={() => fileInputRef.current?.click()}
        onConfirm={handleConfirmCroppedAvatar}
      />

      <ChangePasswordModal
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
        identifierForPolicy={studentCode || username}
        canUseOtpReset={Boolean(studentCode && studentCode.length === 11)}
        studentEmail={email}
      />

      {/* Page Header */}
      <div>
        <h2 className="text-2xl font-black text-ink tracking-tight">
          ตั้งค่าบัญชีและโปรไฟล์
        </h2>
        <p className="text-xs text-ink-muted mt-1">
          จัดการรูปโปรไฟล์ ข้อมูลส่วนตัว ความปลอดภัย และตรวจสอบสถานะการศึกษาในหน้าเดียว
        </p>
      </div>

      {statusError && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2 font-semibold">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{statusError}</span>
        </div>
      )}
      {statusSuccess && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2 font-semibold">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusSuccess}</span>
        </div>
      )}

      {/* Single Unified Account Card */}
      <div className="bg-surface border border-hairline rounded-3xl overflow-hidden shadow-xs">
        {/* Hero Profile Header */}
        <div className="p-6 bg-canvas/50 border-b border-hairline flex flex-col sm:flex-row sm:items-center gap-5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleAvatarSelected}
            className="sr-only"
            id="student-avatar-upload"
          />

          <div className="relative shrink-0 self-start sm:self-auto">
            <button
              type="button"
              disabled={isUploadingAvatar || isDeletingAvatar}
              onClick={() => fileInputRef.current?.click()}
              title="เปลี่ยนรูปโปรไฟล์"
              className="group relative w-20 h-20 rounded-full overflow-hidden border-2 border-primary/25 bg-surface block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-slate-800 text-white flex items-center justify-center text-2xl font-bold">
                  {avatarInitial}
                </div>
              )}
              <span className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                <Camera className="w-5 h-5" />
              </span>
            </button>
            <button
              type="button"
              disabled={isUploadingAvatar || isDeletingAvatar}
              onClick={() => fileInputRef.current?.click()}
              aria-label="เลือกรูปโปรไฟล์ใหม่"
              className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-primary hover:bg-primary-hover text-white flex items-center justify-center border-2 border-surface shadow-xs transition cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-primary/10 text-primary border border-primary/20">
                นักศึกษา
              </span>
              {emailVerifiedAt && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800">
                  <BadgeCheck className="w-3.5 h-3.5" />
                  <span>ยืนยันอีเมลแล้ว</span>
                </span>
              )}
            </div>

            <h3 className="text-lg sm:text-xl font-black text-ink truncate">
              {displayName}
            </h3>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-secondary">
              <span className="font-mono font-semibold text-ink select-all">
                {studentCode || username}
              </span>
              {email && (
                <span className="inline-flex items-center gap-1 font-mono text-ink-muted break-all">
                  <Mail className="w-3.5 h-3.5 text-primary shrink-0" />
                  {email}
                </span>
              )}
            </div>

            <div className="pt-1 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isUploadingAvatar || isDeletingAvatar}
                onClick={() => fileInputRef.current?.click()}
                className="text-[11px] font-bold px-3 py-1 rounded-full bg-surface hover:bg-surface-tonal text-primary border border-hairline transition cursor-pointer"
              >
                {avatarUrl ? "เปลี่ยน / ครอบตัดรูป" : "อัปโหลดรูปโปรไฟล์"}
              </button>
              {avatarUrl && (
                <button
                  type="button"
                  disabled={isDeletingAvatar || isUploadingAvatar}
                  onClick={() => setConfirmDeleteAvatarOpen(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold px-3 py-1 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>{isDeletingAvatar ? "กำลังลบ..." : "ลบรูป"}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Compact Settings Rows */}
        <div className="divide-y divide-hairline">
          {/* Row 1: Personal Info & Contact */}
          <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-canvas border border-hairline text-primary flex items-center justify-center shrink-0 mt-0.5">
                <User className="w-4 h-4" />
              </div>
              <div className="min-w-0 space-y-1 text-xs">
                <div className="font-bold text-ink">
                  ข้อมูลส่วนตัวและช่องทางติดต่อ
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-secondary">
                  <span>ชื่อ: {displayName}</span>
                  <span className="inline-flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-ink-muted" />
                    {savedPhone || "ยังไม่ระบุเบอร์โทร"}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MessageCircle className="w-3.5 h-3.5 text-ink-muted" />
                    {savedLineId || "ยังไม่ระบุ LINE ID"}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={openEditProfileModal}
              className="self-start sm:self-center inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-ink bg-canvas hover:bg-surface-tonal border border-hairline transition shrink-0 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5 text-primary" />
              <span>แก้ไข</span>
            </button>
          </div>

          {/* Row 2: Password & Security */}
          <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-canvas border border-hairline text-primary flex items-center justify-center shrink-0 mt-0.5">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0 space-y-1 text-xs">
                <div className="font-bold text-ink">
                  รหัสผ่านและความปลอดภัย
                </div>
                <p className="text-ink-secondary">
                  รหัสผ่าน: <span className="font-mono tracking-wider">••••••••</span>
                  {studentCode && studentCode.length === 11
                    ? " • เปลี่ยนด้วยรหัสเดิม หรือยืนยันผ่าน OTP อีเมลวิทยาลัยได้"
                    : ""}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setPasswordModalOpen(true)}
              className="self-start sm:self-center inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white bg-primary hover:bg-primary-hover shadow-xs transition shrink-0 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>เปลี่ยนรหัสผ่าน</span>
            </button>
          </div>

          {/* Row 3: Locked Academic Info */}
          <div className="p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-2xl bg-canvas border border-hairline text-primary flex items-center justify-center shrink-0">
                  <GraduationCap className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-ink">
                    ข้อมูลสถานะการศึกษา
                  </div>
                  <p className="text-[11px] text-ink-muted">
                    อ้างอิงจากรหัสนักศึกษาและการลงทะเบียนห้องเรียน
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {canEnrollNewTerm && (
                  <button
                    type="button"
                    onClick={() => setEnrollModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold text-primary bg-primary/10 hover:bg-primary/15 border border-primary/25 transition cursor-pointer"
                  >
                    <span>เข้าร่วมห้องเรียนใหม่</span>
                  </button>
                )}
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-canvas text-ink-muted border border-hairline">
                  <Lock className="w-3 h-3" />
                  <span>ล็อกโดยระบบ</span>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs pl-0 sm:pl-12">
              <div className="p-3 rounded-2xl bg-canvas/70 border border-hairline">
                <span className="text-[11px] text-ink-muted block">ระดับชั้น</span>
                <span className="font-bold text-ink mt-0.5 block">
                  {getProgramLevelLabel(programLevel) || "-"}
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-canvas/70 border border-hairline">
                <span className="text-[11px] text-ink-muted block">สาขาวิชา</span>
                <span className="font-bold text-ink mt-0.5 block">
                  {getMajorLabel(majorCode) || "-"}
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-canvas/70 border border-hairline col-span-2 sm:col-span-1">
                <span className="text-[11px] text-ink-muted block">
                  ปีเข้าเรียน / ห้องเรียน
                </span>
                <span className="font-bold text-ink mt-0.5 block">
                  {entryYear ? `ปี 25${entryYear}` : "-"} • ห้อง{" "}
                  {classroom || "-"}
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-canvas/70 border border-hairline col-span-2">
                <span className="text-[11px] text-ink-muted block">
                  ห้องเรียนที่ลงทะเบียนอยู่
                </span>
                <span className="font-bold text-ink mt-0.5 block">
                  {enrolledTrackLabel || "ยังไม่ได้เข้าร่วมห้องเรียน"}
                  {enrolledTermLabel ? ` • ${enrolledTermLabel}` : ""}
                  {enrolledTrackLabel && !enrolledTermIsActive
                    ? " (ภาคเรียนเก่า)"
                    : ""}
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-canvas/70 border border-hairline col-span-2 sm:col-span-1">
                <span className="text-[11px] text-ink-muted block">
                  อาจารย์ประจำวิชา
                </span>
                <span className="font-bold text-ink mt-0.5 block">
                  {instructorName || "-"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Modal 1: Edit Personal Info & Contact */}
      {editProfileOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
            onClick={() => !isPendingProfile && setEditProfileOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="student-edit-profile-title"
              className="bg-surface border border-hairline w-full max-w-lg max-h-[90vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-hairline flex items-center justify-between gap-3">
                <h3
                  id="student-edit-profile-title"
                  className="text-base font-black text-ink"
                >
                  แก้ไขข้อมูลส่วนตัวและช่องทางติดต่อ
                </h3>
                <button
                  type="button"
                  disabled={isPendingProfile}
                  onClick={() => setEditProfileOpen(false)}
                  aria-label="ปิดหน้าต่าง"
                  className="p-2 rounded-full text-ink-muted hover:text-ink hover:bg-surface-tonal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                onSubmit={handleSaveProfile}
                className="p-5 overflow-y-auto space-y-4 text-xs"
              >
                {modalProfileError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2 font-semibold">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{modalProfileError}</span>
                  </div>
                )}

                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-6">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label
                          htmlFor="modal-student-first-name"
                          className="font-bold text-ink-secondary"
                        >
                          คำนำหน้าและชื่อจริง *
                        </label>
                        <span className="text-[11px] text-ink-muted tabular-nums">
                          {firstNameInput.length}/{MAX_FIRST_NAME_LENGTH}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <select
                          value={prefix}
                          onChange={(e) => setPrefix(e.target.value)}
                          aria-label="คำนำหน้าชื่อ"
                          className="p-3 rounded-2xl border border-hairline bg-surface text-xs font-medium focus:outline-none focus:ring-2 focus:ring-primary shrink-0"
                        >
                          {PROFILE_TITLE_PREFIXES.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                        <input
                          id="modal-student-first-name"
                          type="text"
                          required
                          maxLength={MAX_FIRST_NAME_LENGTH}
                          value={firstNameInput}
                          onChange={(e) => setFirstNameInput(e.target.value)}
                          placeholder="ชื่อจริง"
                          className="flex-1 min-w-0 p-3 rounded-2xl border border-hairline bg-surface focus:outline-none focus:ring-2 focus:ring-primary font-medium"
                        />
                      </div>
                    </div>

                    <div className="sm:col-span-6">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label
                          htmlFor="modal-student-last-name"
                          className="font-bold text-ink-secondary"
                        >
                          นามสกุล *
                        </label>
                        <span className="text-[11px] text-ink-muted tabular-nums">
                          {lastNameInput.length}/{MAX_LAST_NAME_LENGTH}
                        </span>
                      </div>
                      <input
                        id="modal-student-last-name"
                        type="text"
                        required
                        maxLength={MAX_LAST_NAME_LENGTH}
                        value={lastNameInput}
                        onChange={(e) => setLastNameInput(e.target.value)}
                        placeholder="นามสกุล"
                        className="w-full p-3 rounded-2xl border border-hairline bg-surface focus:outline-none focus:ring-2 focus:ring-primary font-medium"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                    หมายเหตุ: เอกสาร PDF ที่ลงนามไปแล้วจะยังคงใช้ชื่อเดิมตามเวลาที่ลงนาม
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="modal-student-phone"
                      className="block font-bold text-ink-secondary mb-1"
                    >
                      เบอร์โทรศัพท์ (ไม่บังคับ)
                    </label>
                    <div className="relative">
                      <input
                        id="modal-student-phone"
                        type="tel"
                        maxLength={MAX_PHONE_LENGTH}
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        placeholder="เช่น 0812345678"
                        className="w-full p-3 pl-10 rounded-2xl border border-hairline bg-surface focus:outline-none focus:ring-2 focus:ring-primary font-mono"
                      />
                      <Phone className="w-4 h-4 text-ink-muted absolute left-3.5 top-3.5" />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="modal-student-line"
                      className="block font-bold text-ink-secondary mb-1"
                    >
                      LINE ID (ไม่บังคับ)
                    </label>
                    <div className="relative">
                      <input
                        id="modal-student-line"
                        type="text"
                        maxLength={MAX_LINE_ID_LENGTH}
                        value={lineInput}
                        onChange={(e) => setLineInput(e.target.value)}
                        placeholder="เช่น kitti_dev.01"
                        className="w-full p-3 pl-10 rounded-2xl border border-hairline bg-surface focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                      <MessageCircle className="w-4 h-4 text-ink-muted absolute left-3.5 top-3.5" />
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-ink-muted">
                  แสดงเฉพาะอาจารย์ที่ปรึกษา อาจารย์ประจำวิชา กรรมการสอบ และสมาชิกในกลุ่มของคุณ
                </p>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-hairline">
                  <button
                    type="button"
                    disabled={isPendingProfile}
                    onClick={() => setEditProfileOpen(false)}
                    className="px-4 py-2 rounded-full font-semibold text-ink-secondary bg-surface hover:bg-surface-tonal border border-hairline transition"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={isPendingProfile}
                    className="px-5 py-2 rounded-full font-bold text-white bg-primary hover:bg-primary-hover disabled:opacity-50 inline-flex items-center gap-1.5 shadow-xs transition"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>
                      {isPendingProfile ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Modal 2: Enroll in New Term Track */}
      {enrollModalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
            onClick={() => setEnrollModalOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="student-enroll-modal-title"
              className="bg-surface border border-hairline w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-hairline flex items-center justify-between gap-3">
                <h3
                  id="student-enroll-modal-title"
                  className="text-base font-black text-ink"
                >
                  เข้าร่วมห้องเรียนภาคเรียนปัจจุบัน
                </h3>
                <button
                  type="button"
                  onClick={() => setEnrollModalOpen(false)}
                  aria-label="ปิดหน้าต่าง"
                  className="p-2 rounded-full text-ink-muted hover:text-ink hover:bg-surface-tonal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5">
                <EnrollNewTermBox
                  currentTrackLabel={
                    enrolledTrackLabel
                      ? `${enrolledTrackLabel}${
                          enrolledTermLabel ? ` (${enrolledTermLabel})` : ""
                        }`
                      : null
                  }
                  activeTermLabel={activeTermLabel}
                />
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
