"use client";

import React, { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  MessageCircle,
  Pencil,
  PenTool,
  Phone,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  updateAdvisorProfileAction,
  updateOwnProfileAction,
} from "@/actions/profileActions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { SignaturePadBox } from "@/components/pdf-signer/SignaturePadBox";
import {
  MAX_BIO_LENGTH,
  MAX_EXPERTISE_LENGTH,
  MAX_LINE_ID_LENGTH,
  MAX_PHONE_LENGTH,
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

export interface ProfileSettingsClientProps {
  userName: string;
  username: string;
  email: string | null;
  userRole: string;
  isDepartmentHead: boolean;
  initialAvatarUrl: string | null;
  initialPhone: string;
  initialLineId: string;
  initialSavedSignatureUrl: string | null;
  initialExpertise: string;
  initialBio: string;
}

const SUGGESTED_EXPERTISE_TAGS = [
  "IoT & Embedded Systems",
  "Web & Cloud Applications",
  "Mobile Development",
  "AI & Machine Learning",
  "Computer Vision",
  "Cybersecurity & Networks",
  "Game & Animation",
];

export function ProfileSettingsClient({
  userName,
  username,
  email,
  userRole,
  isDepartmentHead,
  initialAvatarUrl,
  initialPhone,
  initialLineId,
  initialSavedSignatureUrl,
  initialExpertise,
  initialBio,
}: ProfileSettingsClientProps) {
  const router = useRouter();
  const [isPendingAdvisor, startAdvisorTransition] = useTransition();
  const [isPendingContact, startContactTransition] = useTransition();
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  // Page-level status banners
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusSuccess, setStatusSuccess] = useState<string | null>(null);

  // Avatar & Contact state
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialAvatarUrl);
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isDeletingAvatar, setIsDeletingAvatar] = useState(false);
  const [confirmDeleteAvatarOpen, setConfirmDeleteAvatarOpen] = useState(false);

  const [savedPhone, setSavedPhone] = useState<string>(initialPhone);
  const [savedLineId, setSavedLineId] = useState<string>(initialLineId);
  const [phoneInput, setPhoneInput] = useState<string>(initialPhone);
  const [lineInput, setLineInput] = useState<string>(initialLineId);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [contactModalError, setContactModalError] = useState<string | null>(
    null
  );

  // Password modal
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);

  // Private Signature state + modal
  const [signatureModalOpen, setSignatureModalOpen] = useState(false);
  const [inkColor, setInkColor] = useState<string>("#0f172a");
  const [savedSignatureUrl, setSavedSignatureUrl] = useState<string | null>(
    initialSavedSignatureUrl
  );
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(
    initialSavedSignatureUrl
  );
  const [signatureBlob, setSignatureBlob] = useState<Blob | null>(null);
  const [saveForFuture, setSaveForFuture] = useState<boolean>(true);
  const [isSavingSignature, setIsSavingSignature] = useState<boolean>(false);
  const [isDeletingSignature, setIsDeletingSignature] = useState<boolean>(false);
  const [confirmDeleteSigOpen, setConfirmDeleteSigOpen] =
    useState<boolean>(false);
  const [sigModalError, setSigModalError] = useState<string | null>(null);

  // Advisor profile state + modal
  const [savedExpertise, setSavedExpertise] = useState<string>(initialExpertise);
  const [savedBio, setSavedBio] = useState<string>(initialBio);
  const [expertiseInput, setExpertiseInput] = useState<string>(initialExpertise);
  const [bioInput, setBioInput] = useState<string>(initialBio);
  const [advisorModalOpen, setAdvisorModalOpen] = useState(false);
  const [advisorModalError, setAdvisorModalError] = useState<string | null>(
    null
  );

  const avatarInitial = userName.trim().charAt(0).toUpperCase() || "อ";

  const roleBadgeLabel =
    userRole === "ADMIN"
      ? "ผู้ดูแลระบบ"
      : userRole === "INSTRUCTOR"
      ? "อาจารย์ประจำวิชา"
      : "อาจารย์";

  // Scroll lock & Escape handler for modals
  useEffect(() => {
    const anyOpen =
      contactModalOpen || signatureModalOpen || advisorModalOpen;
    if (!anyOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "Escape" &&
        !isPendingContact &&
        !isPendingAdvisor &&
        !isSavingSignature &&
        !isDeletingSignature &&
        !confirmDeleteSigOpen
      ) {
        setContactModalOpen(false);
        setSignatureModalOpen(false);
        setAdvisorModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [
    contactModalOpen,
    signatureModalOpen,
    advisorModalOpen,
    isPendingContact,
    isPendingAdvisor,
    isSavingSignature,
    isDeletingSignature,
    confirmDeleteSigOpen,
  ]);

  const handleAvatarSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (avatarInputRef.current) avatarInputRef.current.value = "";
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

  const handleSaveContact = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setContactModalError(null);
    setStatusError(null);
    setStatusSuccess(null);

    const fd = new FormData();
    fd.set("phone", phoneInput);
    fd.set("lineId", lineInput);

    startContactTransition(async () => {
      const res = await updateOwnProfileAction(fd);
      if (res?.error) {
        setContactModalError(res.error);
        return;
      }
      setSavedPhone(res?.phone ?? "");
      setSavedLineId(res?.lineId ?? "");
      setContactModalOpen(false);
      setStatusSuccess("บันทึกช่องทางติดต่อเรียบร้อยแล้ว");
      router.refresh();
    });
  };

  const handleSavePrivateSignature = async () => {
    if (!signatureBlob) {
      setSigModalError("กรุณาวาดลายเซ็นใหม่ หรืออัปโหลดไฟล์ .png ก่อนกดบันทึก");
      return;
    }

    setSigModalError(null);
    setStatusError(null);
    setStatusSuccess(null);
    setIsSavingSignature(true);
    try {
      const fd = new FormData();
      fd.append("signature", signatureBlob, "signature.png");
      const res = await fetch("/api/signatures", {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.error || !data?.savedSignatureUrl) {
        setSigModalError(data?.error || "ไม่สามารถบันทึกลายเซ็นส่วนตัวได้");
        return;
      }
      setSavedSignatureUrl(data.savedSignatureUrl);
      setSignatureDataUrl(data.savedSignatureUrl);
      setSignatureBlob(null);
      setSignatureModalOpen(false);
      setStatusSuccess("บันทึกลายเซ็นส่วนตัวเรียบร้อยแล้ว พร้อมใช้งานทันทีในหน้าลงนามเอกสาร");
      router.refresh();
    } catch {
      setSigModalError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์");
    } finally {
      setIsSavingSignature(false);
    }
  };

  const executeDeleteSignature = async () => {
    setConfirmDeleteSigOpen(false);
    setSigModalError(null);
    setStatusError(null);
    setStatusSuccess(null);
    setIsDeletingSignature(true);
    try {
      const res = await fetch("/api/signatures", { method: "DELETE" });
      if (!res.ok) {
        setSigModalError("ไม่สามารถลบลายเซ็นส่วนตัวได้");
        return;
      }
      setSavedSignatureUrl(null);
      setSignatureDataUrl(null);
      setSignatureBlob(null);
      setSignatureModalOpen(false);
      setStatusSuccess("ลบลายเซ็นที่บันทึกไว้ออกจากบัญชีเรียบร้อยแล้ว");
      router.refresh();
    } catch {
      setSigModalError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์");
    } finally {
      setIsDeletingSignature(false);
    }
  };

  const handleAppendExpertiseTag = (tag: string) => {
    const existing = expertiseInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (existing.some((t) => t.toLowerCase() === tag.toLowerCase())) return;
    const nextValue = existing.length > 0 ? `${existing.join(", ")}, ${tag}` : tag;
    if (nextValue.length > MAX_EXPERTISE_LENGTH) return;
    setExpertiseInput(nextValue);
  };

  const handleSaveAdvisorProfile = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAdvisorModalError(null);
    setStatusError(null);
    setStatusSuccess(null);
    const fd = new FormData();
    fd.set("expertise", expertiseInput);
    fd.set("bio", bioInput);
    startAdvisorTransition(async () => {
      const res = await updateAdvisorProfileAction(fd);
      if (res?.error) {
        setAdvisorModalError(res.error);
      } else {
        setSavedExpertise(expertiseInput.trim());
        setSavedBio(bioInput.trim());
        setAdvisorModalOpen(false);
        setStatusSuccess("บันทึกข้อมูลความเชี่ยวชาญและแนวทางที่ปรึกษาเรียบร้อยแล้ว");
        router.refresh();
      }
    });
  };

  const expertiseTagsList = savedExpertise
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <div className="space-y-5 max-w-3xl">
      <ConfirmDialog
        open={confirmDeleteSigOpen}
        title="ยืนยันลบลายเซ็นส่วนตัว"
        description="ต้องการลบลายเซ็นอิเล็กทรอนิกส์ที่บันทึกไว้ในโปรไฟล์ออกใช่หรือไม่? ลายเซ็นที่ประทับไปแล้วบนเอกสารเดิมจะไม่ได้รับผลกระทบ"
        confirmLabel="ยืนยันลบลายเซ็น"
        variant="danger"
        loading={isDeletingSignature}
        onConfirm={executeDeleteSignature}
        onCancel={() => setConfirmDeleteSigOpen(false)}
      />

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
        onPickAnother={() => avatarInputRef.current?.click()}
        onConfirm={handleConfirmCroppedAvatar}
      />

      <ChangePasswordModal
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
        identifierForPolicy={username}
        canUseOtpReset={false}
      />

      {/* Page Header */}
      <div>
        <h2 className="text-2xl font-black text-ink tracking-tight">
          โปรไฟล์และลายเซ็นของฉัน
        </h2>
        <p className="text-xs text-ink-muted mt-1">
          จัดการรูปโปรไฟล์ ช่องทางติดต่อ รหัสผ่าน และลายเซ็นส่วนตัวในหน้าเดียว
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
            ref={avatarInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleAvatarSelected}
            className="sr-only"
            id="staff-avatar-upload"
          />

          <div className="relative shrink-0 self-start sm:self-auto">
            <button
              type="button"
              disabled={isUploadingAvatar || isDeletingAvatar}
              onClick={() => avatarInputRef.current?.click()}
              title="เปลี่ยนรูปโปรไฟล์"
              className="group relative w-20 h-20 rounded-full overflow-hidden border-2 border-primary/25 bg-surface block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={userName}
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
              onClick={() => avatarInputRef.current?.click()}
              aria-label="เลือกรูปโปรไฟล์ใหม่"
              className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-primary hover:bg-primary-hover text-white flex items-center justify-center border-2 border-surface shadow-xs transition cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-primary/10 text-primary border border-primary/20">
                {roleBadgeLabel}
                {isDepartmentHead ? " • หัวหน้าแผนกวิชา" : ""}
              </span>
            </div>

            <h3 className="text-lg sm:text-xl font-black text-ink truncate">
              {userName}
            </h3>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-secondary">
              <span className="font-mono font-semibold text-ink">{username}</span>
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
                onClick={() => avatarInputRef.current?.click()}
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
          {/* Row 1: Contact Info */}
          <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-canvas border border-hairline text-primary flex items-center justify-center shrink-0 mt-0.5">
                <Phone className="w-4 h-4" />
              </div>
              <div className="min-w-0 space-y-1 text-xs">
                <div className="font-bold text-ink">ช่องทางติดต่อ</div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-secondary">
                  <span>{savedPhone || "ยังไม่ระบุเบอร์โทรศัพท์"}</span>
                  <span className="inline-flex items-center gap-1">
                    <MessageCircle className="w-3.5 h-3.5 text-ink-muted" />
                    {savedLineId || "ยังไม่ระบุ LINE ID"}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setPhoneInput(savedPhone);
                setLineInput(savedLineId);
                setContactModalError(null);
                setContactModalOpen(true);
              }}
              className="self-start sm:self-center inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-ink bg-canvas hover:bg-surface-tonal border border-hairline transition shrink-0 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5 text-primary" />
              <span>แก้ไข</span>
            </button>
          </div>

          {/* Row 2: Password */}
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

          {/* Row 3: Private E-Signature */}
          <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-canvas border border-hairline text-primary flex items-center justify-center shrink-0 mt-0.5">
                <PenTool className="w-4 h-4" />
              </div>
              <div className="min-w-0 space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-ink">
                    ลายเซ็นอิเล็กทรอนิกส์ส่วนตัว
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <Lock className="w-2.5 h-2.5" />
                    <span>ส่วนตัว</span>
                  </span>
                </div>
                {savedSignatureUrl ? (
                  <div className="inline-flex items-center gap-3 p-2 rounded-xl bg-white border border-hairline">
                    <img
                      src={savedSignatureUrl}
                      alt="ตัวอย่างลายเซ็น"
                      className="h-9 max-w-[140px] object-contain"
                    />
                    <span className="text-[11px] font-semibold text-emerald-700">
                      พร้อมใช้ลงนาม ทค.1
                    </span>
                  </div>
                ) : (
                  <p className="text-ink-muted">
                    ยังไม่ได้บันทึกลายเซ็นไว้ล่วงหน้า (วาดหรืออัปโหลด PNG ได้)
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setSigModalError(null);
                setSignatureDataUrl(savedSignatureUrl);
                setSignatureBlob(null);
                setSignatureModalOpen(true);
              }}
              className="self-start sm:self-center inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-ink bg-canvas hover:bg-surface-tonal border border-hairline transition shrink-0 cursor-pointer"
            >
              <PenTool className="w-3.5 h-3.5 text-primary" />
              <span>จัดการลายเซ็น</span>
            </button>
          </div>

          {/* Row 4 (ADVISOR only): Public Expertise & Bio */}
          {userRole === "ADVISOR" && (
            <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-canvas border border-hairline text-primary flex items-center justify-center shrink-0 mt-0.5">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="min-w-0 space-y-1.5 text-xs">
                  <div className="font-bold text-ink">
                    ข้อมูลความเชี่ยวชาญในทำเนียบอาจารย์
                  </div>
                  {expertiseTagsList.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {expertiseTagsList.slice(0, 5).map((tag) => (
                        <span
                          key={tag}
                          className="text-[11px] px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 font-semibold"
                        >
                          {tag}
                        </span>
                      ))}
                      {expertiseTagsList.length > 5 && (
                        <span className="text-[11px] text-ink-muted px-1">
                          +{expertiseTagsList.length - 5}
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="text-ink-muted">ยังไม่ได้ระบุสาขาที่ชำนาญ</p>
                  )}
                  {savedBio && (
                    <p className="text-ink-secondary line-clamp-2 break-words">
                      {savedBio}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setExpertiseInput(savedExpertise);
                  setBioInput(savedBio);
                  setAdvisorModalError(null);
                  setAdvisorModalOpen(true);
                }}
                className="self-start sm:self-center inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-ink bg-canvas hover:bg-surface-tonal border border-hairline transition shrink-0 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5 text-primary" />
                <span>แก้ไข</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Modal 1: Contact Info */}
      {contactModalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
            onClick={() => !isPendingContact && setContactModalOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="staff-contact-modal-title"
              className="bg-surface border border-hairline w-full max-w-md rounded-3xl shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-hairline flex items-center justify-between gap-3">
                <h3
                  id="staff-contact-modal-title"
                  className="text-base font-black text-ink"
                >
                  แก้ไขช่องทางติดต่อ
                </h3>
                <button
                  type="button"
                  disabled={isPendingContact}
                  onClick={() => setContactModalOpen(false)}
                  aria-label="ปิดหน้าต่าง"
                  className="p-2 rounded-full text-ink-muted hover:text-ink hover:bg-surface-tonal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveContact} className="p-5 space-y-4 text-xs">
                {contactModalError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2 font-semibold">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{contactModalError}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="modal-staff-phone"
                    className="block font-bold text-ink-secondary mb-1"
                  >
                    เบอร์โทรศัพท์ (ไม่บังคับ)
                  </label>
                  <div className="relative">
                    <input
                      id="modal-staff-phone"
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
                    htmlFor="modal-staff-line"
                    className="block font-bold text-ink-secondary mb-1"
                  >
                    LINE ID (ไม่บังคับ)
                  </label>
                  <div className="relative">
                    <input
                      id="modal-staff-line"
                      type="text"
                      maxLength={MAX_LINE_ID_LENGTH}
                      value={lineInput}
                      onChange={(e) => setLineInput(e.target.value)}
                      placeholder="เช่น advisor_utc"
                      className="w-full p-3 pl-10 rounded-2xl border border-hairline bg-surface focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                    <MessageCircle className="w-4 h-4 text-ink-muted absolute left-3.5 top-3.5" />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-hairline">
                  <button
                    type="button"
                    disabled={isPendingContact}
                    onClick={() => setContactModalOpen(false)}
                    className="px-4 py-2 rounded-full font-semibold text-ink-secondary bg-surface hover:bg-surface-tonal border border-hairline transition"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={isPendingContact}
                    className="px-5 py-2 rounded-full font-bold text-white bg-primary hover:bg-primary-hover disabled:opacity-50 inline-flex items-center gap-1.5 shadow-xs transition"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>
                      {isPendingContact ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Modal 2: Private Electronic Signature */}
      {signatureModalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
            onClick={() =>
              !isSavingSignature &&
              !isDeletingSignature &&
              setSignatureModalOpen(false)
            }
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="staff-sig-modal-title"
              className="bg-surface border border-hairline w-full max-w-2xl max-h-[92vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-hairline flex items-center justify-between gap-3 shrink-0">
                <div>
                  <h3
                    id="staff-sig-modal-title"
                    className="text-base font-black text-ink"
                  >
                    จัดการลายเซ็นอิเล็กทรอนิกส์ส่วนตัว
                  </h3>
                  <p className="text-[11px] text-ink-muted mt-0.5">
                    วาดสดหรืออัปโหลด PNG พื้นหลังโปร่งใสสำหรับเรียกใช้เวลาลงนามเอกสาร
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isSavingSignature || isDeletingSignature}
                  onClick={() => setSignatureModalOpen(false)}
                  aria-label="ปิดหน้าต่าง"
                  className="p-2 rounded-full text-ink-muted hover:text-ink hover:bg-surface-tonal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-4 text-xs">
                {sigModalError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2 font-semibold">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{sigModalError}</span>
                  </div>
                )}

                <SignaturePadBox
                  inkColor={inkColor}
                  onInkColorChange={setInkColor}
                  signatureDataUrl={signatureDataUrl}
                  onSignatureChange={(dataUrl, blob) => {
                    setSignatureDataUrl(dataUrl);
                    setSignatureBlob(blob);
                  }}
                  savedSignatureUrl={savedSignatureUrl}
                  saveForFuture={saveForFuture}
                  onSaveForFutureChange={setSaveForFuture}
                  onDeleteSavedSignature={() => setConfirmDeleteSigOpen(true)}
                  onError={setSigModalError}
                />

                <div className="p-3.5 rounded-2xl bg-canvas/70 border border-hairline text-[11px] text-ink-secondary">
                  รูปลายเซ็นต้นฉบับเข้าถึงได้เฉพาะบัญชีของคุณและผู้ดูแลระบบเท่านั้น สามารถเปลี่ยนหรือลบออกได้ตลอดเวลา
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-hairline">
                  {savedSignatureUrl ? (
                    <button
                      type="button"
                      disabled={isDeletingSignature || isSavingSignature}
                      onClick={() => setConfirmDeleteSigOpen(true)}
                      className="px-4 py-2 rounded-full font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 inline-flex items-center gap-1.5 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>ลบลายเซ็นที่บันทึกไว้</span>
                    </button>
                  ) : (
                    <span />
                  )}

                  <div className="flex items-center gap-2 ml-auto">
                    <button
                      type="button"
                      disabled={isSavingSignature || isDeletingSignature}
                      onClick={() => setSignatureModalOpen(false)}
                      className="px-4 py-2 rounded-full font-semibold text-ink-secondary bg-surface hover:bg-surface-tonal border border-hairline transition"
                    >
                      ปิด
                    </button>
                    <button
                      type="button"
                      disabled={isSavingSignature || !signatureBlob}
                      onClick={handleSavePrivateSignature}
                      className="px-5 py-2 rounded-full font-bold text-white bg-primary hover:bg-primary-hover disabled:opacity-45 inline-flex items-center gap-1.5 shadow-xs transition"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>
                        {isSavingSignature
                          ? "กำลังบันทึก..."
                          : "บันทึกลายเซ็นส่วนตัว"}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Modal 3 (ADVISOR only): Public Expertise & Bio */}
      {advisorModalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
            onClick={() => !isPendingAdvisor && setAdvisorModalOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="advisor-edit-modal-title"
              className="bg-surface border border-hairline w-full max-w-xl max-h-[92vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-hairline flex items-center justify-between gap-3 shrink-0">
                <h3
                  id="advisor-edit-modal-title"
                  className="text-base font-black text-ink"
                >
                  แก้ไขข้อมูลความเชี่ยวชาญในทำเนียบอาจารย์
                </h3>
                <button
                  type="button"
                  disabled={isPendingAdvisor}
                  onClick={() => setAdvisorModalOpen(false)}
                  aria-label="ปิดหน้าต่าง"
                  className="p-2 rounded-full text-ink-muted hover:text-ink hover:bg-surface-tonal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                onSubmit={handleSaveAdvisorProfile}
                className="p-5 overflow-y-auto space-y-4 text-xs"
              >
                {advisorModalError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2 font-semibold">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{advisorModalError}</span>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor="modal-settings-expertise"
                      className="font-bold text-ink-secondary"
                    >
                      สาขาที่ชำนาญ คั่นด้วยเครื่องหมาย ,:
                    </label>
                    <span className="text-[11px] text-ink-muted tabular-nums">
                      {expertiseInput.length}/{MAX_EXPERTISE_LENGTH}
                    </span>
                  </div>
                  <input
                    id="modal-settings-expertise"
                    type="text"
                    maxLength={MAX_EXPERTISE_LENGTH}
                    value={expertiseInput}
                    onChange={(e) => setExpertiseInput(e.target.value)}
                    placeholder="เช่น Internet of Things, Web, AI, Security"
                    className="w-full p-3 rounded-2xl border border-hairline bg-surface focus:outline-none focus:ring-2 focus:ring-primary font-medium"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {SUGGESTED_EXPERTISE_TAGS.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => handleAppendExpertiseTag(tag)}
                        className="text-[11px] px-2.5 py-1 rounded-full bg-primary/10 hover:bg-primary/15 text-primary border border-primary/20 font-semibold transition"
                      >
                        + {tag}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor="modal-settings-bio"
                      className="font-bold text-ink-secondary"
                    >
                      รายละเอียดหัวข้อที่สนใจ / แนวทางที่ปรึกษา:
                    </label>
                    <span className="text-[11px] text-ink-muted tabular-nums">
                      {bioInput.length}/{MAX_BIO_LENGTH}
                    </span>
                  </div>
                  <textarea
                    id="modal-settings-bio"
                    rows={4}
                    maxLength={MAX_BIO_LENGTH}
                    value={bioInput}
                    onChange={(e) => setBioInput(e.target.value)}
                    placeholder="ระบุแนวทางการรับเป็นที่ปรึกษา หัวข้อที่สนใจ และลิงก์ผลงาน https://..."
                    className="w-full p-3 rounded-2xl border border-hairline bg-surface focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-hairline">
                  <button
                    type="button"
                    disabled={isPendingAdvisor}
                    onClick={() => setAdvisorModalOpen(false)}
                    className="px-4 py-2 rounded-full font-semibold text-ink-secondary bg-surface hover:bg-surface-tonal border border-hairline transition"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={isPendingAdvisor}
                    className="px-5 py-2 rounded-full font-bold text-white bg-primary hover:bg-primary-hover disabled:opacity-50 inline-flex items-center gap-1.5 shadow-xs transition"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>
                      {isPendingAdvisor ? "กำลังบันทึก..." : "บันทึกความเชี่ยวชาญ"}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
