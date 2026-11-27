"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Lock,
  PenTool,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { updateAdvisorProfileAction } from "@/actions/profileActions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { SignaturePadBox } from "@/components/pdf-signer/SignaturePadBox";

interface ProfileSettingsClientProps {
  userName: string;
  userRole: string;
  isDepartmentHead: boolean;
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
  userRole,
  isDepartmentHead,
  initialSavedSignatureUrl,
  initialExpertise,
  initialBio,
}: ProfileSettingsClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Private Signature state (standard black ink only)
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
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState<boolean>(false);

  // Advisor profile state
  const [expertise, setExpertise] = useState<string>(initialExpertise);
  const [bio, setBio] = useState<string>(initialBio);

  // Inline messages
  const [sigSuccess, setSigSuccess] = useState<string | null>(null);
  const [sigError, setSigError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const handleSavePrivateSignature = async () => {
    if (!signatureBlob) {
      setSigError("กรุณาวาดลายเซ็นใหม่ หรืออัปโหลดไฟล์ .png ก่อนกดบันทึก");
      return;
    }

    setSigError(null);
    setSigSuccess(null);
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
        setSigError(data?.error || "ไม่สามารถบันทึกลายเซ็นส่วนตัวได้");
        return;
      }
      setSavedSignatureUrl(data.savedSignatureUrl);
      setSignatureDataUrl(data.savedSignatureUrl);
      setSignatureBlob(null);
      setSigSuccess("บันทึกลายเซ็นส่วนตัวเรียบร้อยแล้ว พร้อมใช้งานทันทีในหน้าลงนามเอกสาร");
      router.refresh();
    } catch {
      setSigError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์");
    } finally {
      setIsSavingSignature(false);
    }
  };

  const executeDeleteSignature = async () => {
    setConfirmDeleteOpen(false);
    setSigError(null);
    setSigSuccess(null);
    setIsDeletingSignature(true);
    try {
      const res = await fetch("/api/signatures", { method: "DELETE" });
      if (!res.ok) {
        setSigError("ไม่สามารถลบลายเซ็นส่วนตัวได้");
        return;
      }
      setSavedSignatureUrl(null);
      setSignatureDataUrl(null);
      setSignatureBlob(null);
      setSigSuccess("ลบลายเซ็นที่บันทึกไว้ออกจากบัญชีเรียบร้อยแล้ว");
      router.refresh();
    } catch {
      setSigError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์");
    } finally {
      setIsDeletingSignature(false);
    }
  };

  const handleAppendExpertiseTag = (tag: string) => {
    const existing = expertise
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (existing.some((t) => t.toLowerCase() === tag.toLowerCase())) return;
    setExpertise(existing.length > 0 ? `${existing.join(", ")}, ${tag}` : tag);
  };

  const handleSaveAdvisorProfile = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);
    const fd = new FormData();
    fd.set("expertise", expertise);
    fd.set("bio", bio);
    startTransition(async () => {
      const res = await updateAdvisorProfileAction(fd);
      if (res?.error) {
        setProfileError(res.error);
      } else {
        setProfileSuccess("บันทึกข้อมูลความเชี่ยวชาญและแนวทางที่ปรึกษาเรียบร้อยแล้ว");
        router.refresh();
      }
    });
  };

  const roleBadgeLabel =
    userRole === "ADMIN"
      ? "ผู้ดูแลระบบ"
      : userRole === "INSTRUCTOR"
      ? "อาจารย์ประจำวิชา"
      : "อาจารย์ (ที่ปรึกษา / ผู้เชี่ยวชาญ)";

  return (
    <div className="space-y-6 max-w-4xl">
      <ConfirmDialog
        open={confirmDeleteOpen}
        title="ยืนยันลบลายเซ็นส่วนตัว"
        description="ต้องการลบลายเซ็นอิเล็กทรอนิกส์ที่บันทึกไว้ในโปรไฟล์ออกใช่หรือไม่? (ลายเซ็นที่ประทับไปแล้วบนเอกสาร PDF เดิมจะไม่ได้รับผลกระทบ)"
        confirmLabel="ยืนยันลบลายเซ็น"
        variant="danger"
        loading={isDeletingSignature}
        onConfirm={executeDeleteSignature}
        onCancel={() => setConfirmDeleteOpen(false)}
      />

      {/* Page Header */}
      <div className="border-b border-slate-200 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-indigo-600" />
          <span className="text-xs font-bold text-indigo-700 uppercase tracking-wider">
            {roleBadgeLabel}
            {isDepartmentHead ? " • หัวหน้าแผนกวิชา" : ""}
          </span>
        </div>
        <h2 className="text-2xl font-black text-slate-800 tracking-tight mt-0.5">
          โปรไฟล์และลายเซ็นของฉัน
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          จัดการลายเซ็นอิเล็กทรอนิกส์ส่วนตัวสำหรับใช้ลงนามเอกสารในระบบ{" "}
          {userRole === "ADVISOR" && "และกำหนดข้อมูลความเชี่ยวชาญที่แสดงในทำเนียบอาจารย์"}
        </p>
      </div>

      {/* SECTION 1: Private Electronic Signature (All Staff Roles) */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center justify-center shrink-0">
              <PenTool className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">
                ลายเซ็นอิเล็กทรอนิกส์ส่วนตัว (Private E-Signature)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                วาดสดหรืออัปโหลดไฟล์ PNG พื้นหลังโปร่งใสเก็บไว้ล่วงหน้า เพื่อเรียกใช้ทันทีเวลาลงนามแบบ ทค.1
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
            <Lock className="w-3.5 h-3.5 text-emerald-700" />
            <span>ส่วนตัว • เห็นและจัดการได้เฉพาะท่านและผู้ดูแลระบบ</span>
          </span>
        </div>

        {sigError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{sigError}</span>
          </div>
        )}
        {sigSuccess && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{sigSuccess}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          <div className="md:col-span-7">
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
              onDeleteSavedSignature={() => setConfirmDeleteOpen(true)}
              onError={setSigError}
            />
          </div>

          <div className="md:col-span-5 space-y-3 text-xs">
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center gap-1.5 font-bold text-slate-800">
                <ShieldCheck className="w-4 h-4 text-indigo-600" />
                <span>การรักษาความปลอดภัยของลายเซ็น</span>
              </div>
              <ul className="space-y-1 text-[11px] text-slate-600 list-disc pl-4 leading-relaxed">
                <li>รูปลายเซ็นต้นฉบับเข้าถึงได้เฉพาะบัญชีของคุณและ Admin เท่านั้น</li>
                <li>นักศึกษาและอาจารย์ท่านอื่นไม่สามารถเปิดดูหรือดาวน์โหลดไฟล์ลายเซ็นต้นฉบับของคุณได้</li>
                <li>สามารถเปลี่ยนหรือลบออกจากโปรไฟล์ได้ตลอดเวลา</li>
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isSavingSignature || !signatureBlob}
                onClick={handleSavePrivateSignature}
                className="flex-1 py-2.5 px-4 rounded-xl font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 shadow-xs flex items-center justify-center gap-1.5 transition"
              >
                <Save className="w-4 h-4" />
                <span>{isSavingSignature ? "กำลังบันทึก..." : "บันทึกลายเซ็นส่วนตัว"}</span>
              </button>

              {savedSignatureUrl && (
                <button
                  type="button"
                  disabled={isDeletingSignature}
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="py-2.5 px-3.5 rounded-xl font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 inline-flex items-center gap-1 transition"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>ลบ</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 2: Advisor Public Directory Profile (Only for ADVISOR role) */}
      {userRole === "ADVISOR" && (
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs space-y-4">
          <div className="flex items-start gap-3 pb-3 border-b border-slate-100">
            <div className="w-10 h-10 rounded-2xl bg-purple-50 text-purple-700 border border-purple-200 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">
                ข้อมูลความเชี่ยวชาญสำหรับแสดงในทำเนียบอาจารย์
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                ข้อมูลส่วนนี้จะแสดงให้นักศึกษาดูประกอบการตัดสินใจเลือกอาจารย์ที่ปรึกษาและอาจารย์ผู้เชี่ยวชาญ
              </p>
            </div>
          </div>

          {profileError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2 font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{profileError}</span>
            </div>
          )}
          {profileSuccess && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{profileSuccess}</span>
            </div>
          )}

          <form onSubmit={handleSaveAdvisorProfile} className="space-y-4 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">ชื่อ-นามสกุล:</label>
              <input
                type="text"
                disabled
                value={userName}
                className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-500 font-semibold"
              />
            </div>

            <div>
              <label
                htmlFor="settings-expertise"
                className="block font-bold text-slate-700 mb-1"
              >
                สาขาที่ชำนาญ / ความเชี่ยวชาญเฉพาะทาง (คั่นด้วยเครื่องหมาย ,):
              </label>
              <input
                id="settings-expertise"
                type="text"
                value={expertise}
                onChange={(e) => setExpertise(e.target.value)}
                placeholder="เช่น Internet of Things (IoT), Web, AI, Security"
                className="w-full p-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500 font-medium"
              />
              <p className="text-[11px] text-slate-400 mt-1.5">
                คลิกเพื่อเพิ่มคำค้นหาแนะนำ:
              </p>
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {SUGGESTED_EXPERTISE_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => handleAppendExpertiseTag(tag)}
                    className="text-[11px] px-2.5 py-1 rounded-full bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 font-semibold transition"
                  >
                    + {tag}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="settings-bio" className="block font-bold text-slate-700 mb-1">
                รายละเอียดหัวข้อที่สนใจ / แนวทางการรับเป็นที่ปรึกษาและผู้เชี่ยวชาญ:
              </label>
              <textarea
                id="settings-bio"
                rows={4}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="ระบุแนวทางการรับเป็นที่ปรึกษา หัวข้อที่สนใจ และสามารถวางลิงก์ผลงาน https://... ได้"
                className="w-full p-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                * สามารถวางลิงก์ผลงาน / GitHub (https://...) ได้ ระบบจะแสดงเป็นลิงก์คลิกได้ในทำเนียบอาจารย์
              </p>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={isPending}
                className="px-6 py-2.5 rounded-xl font-bold text-white bg-purple-600 hover:bg-purple-700 disabled:opacity-50 flex items-center gap-2 shadow-sm transition"
              >
                <Save className="w-4 h-4" />
                <span>{isPending ? "กำลังบันทึก..." : "บันทึกข้อมูลความเชี่ยวชาญ"}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
