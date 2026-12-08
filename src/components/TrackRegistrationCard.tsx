"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateTrackRegistrationSettingsAction } from "@/actions/scheduleActions";
import { JOIN_CODE_MAX_LENGTH, validateJoinCodeFormat } from "@/lib/studentCode";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  KeyRound,
  Copy,
  Check,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Users,
  BookOpen,
} from "lucide-react";

interface TrackRegistrationCardProps {
  trackId: string;
  trackLabel: string;
  initialJoinCode: string | null;
  initialIsOpen: boolean;
  initialCurriculumCode: string | null;
  initialMajorName: string;
  enrolledCount: number;
  isAdmin: boolean;
}

export function TrackRegistrationCard({
  trackId,
  trackLabel,
  initialJoinCode,
  initialIsOpen,
  initialCurriculumCode,
  initialMajorName,
  enrolledCount,
  isAdmin,
}: TrackRegistrationCardProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [joinCode, setJoinCode] = useState(initialJoinCode || "");
  const [isOpen, setIsOpen] = useState(initialIsOpen);
  const [curriculumCode, setCurriculumCode] = useState(initialCurriculumCode || "");
  const [majorName, setMajorName] = useState(initialMajorName);
  const [copied, setCopied] = useState(false);
  const [showRegenerateConfirm, setShowRegenerateConfirm] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleCopy = async () => {
    if (!joinCode) return;
    try {
      await navigator.clipboard.writeText(joinCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setErrorMsg("ไม่สามารถคัดลอกรหัสเข้าห้องเรียนได้ กรุณาคัดลอกด้วยตนเอง");
    }
  };

  const submitSettings = (
    mode: "SAVE" | "GENERATE",
    overrideIsOpen?: boolean,
    rollbackIsOpen?: boolean
  ) => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (mode === "SAVE") {
      const validationErr = validateJoinCodeFormat(joinCode);
      if (validationErr) {
        if (rollbackIsOpen !== undefined) setIsOpen(rollbackIsOpen);
        setErrorMsg(validationErr);
        return;
      }
    }

    const fd = new FormData();
    fd.append("trackId", trackId);
    fd.append("mode", mode);
    fd.append("joinCode", joinCode);
    fd.append("isRegistrationOpen", String(overrideIsOpen ?? isOpen));
    if (isAdmin) {
      fd.append("curriculumCode", curriculumCode);
      fd.append("majorName", majorName);
    }

    startTransition(async () => {
      const res = await updateTrackRegistrationSettingsAction(fd);
      if (res?.error) {
        if (rollbackIsOpen !== undefined) setIsOpen(rollbackIsOpen);
        setErrorMsg(res.error);
        return;
      }
      if (res?.joinCode !== undefined) setJoinCode(res.joinCode || "");
      if (res?.isRegistrationOpen !== undefined) setIsOpen(res.isRegistrationOpen);
      if (res?.curriculumCode !== undefined) {
        setCurriculumCode(res.curriculumCode || "");
      }
      if (res?.majorName !== undefined) setMajorName(res.majorName || "");
      setSuccessMsg(
        mode === "GENERATE"
          ? "สุ่มรหัสเข้าห้องเรียนใหม่เรียบร้อยแล้ว"
          : "บันทึกการตั้งค่าห้องเรียนและรหัสรับสมัครเรียบร้อยแล้ว"
      );
      router.refresh();
    });
  };

  const handleToggleOpen = () => {
    const prevVal = isOpen;
    const nextVal = !isOpen;
    setIsOpen(nextVal);
    submitSettings("SAVE", nextVal, prevVal);
  };

  return (
    <div className="bg-surface border border-hairline rounded-3xl p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
      <ConfirmDialog
        open={showRegenerateConfirm}
        title="ยืนยันสุ่มรหัสเข้าห้องเรียนใหม่"
        description="รหัสเข้าห้องเรียนเดิมจะใช้งานไม่ได้ทันทีสำหรับนักศึกษาที่ยังไม่ได้ลงทะเบียน แต่ผู้ที่ลงทะเบียนเข้าห้องแล้วจะยังใช้งานได้ตามปกติ ต้องการสุ่มรหัสใหม่ใช่หรือไม่?"
        confirmLabel="ยืนยันสุ่มรหัสใหม่"
        variant="warning"
        loading={isPending}
        onConfirm={() => {
          setShowRegenerateConfirm(false);
          submitSettings("GENERATE");
        }}
        onCancel={() => setShowRegenerateConfirm(false)}
      />

      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-hairline">
        <div className="flex items-start gap-2.5">
          <span className="w-9 h-9 rounded-2xl bg-primary-container text-primary-on-container flex items-center justify-center shrink-0">
            <KeyRound className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-ink">
              รหัสเข้าห้องเรียนสำหรับลงทะเบียนนักศึกษา ({trackLabel})
            </h3>
            <p className="text-xs text-ink-muted">
              นักศึกษาต้องกรอกรหัสนี้คู่กับรหัสนักศึกษา 11 หลัก และยืนยัน OTP ทางอีเมล @utc.ac.th
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-canvas border border-hairline text-ink-secondary">
            <Users className="w-3.5 h-3.5 text-primary" />
            <span>นักศึกษาในห้อง: {enrolledCount} คน</span>
          </span>

          <button
            type="button"
            disabled={isPending}
            onClick={handleToggleOpen}
            className={`px-3 py-1 rounded-full text-xs font-semibold border transition cursor-pointer ${
              isOpen
                ? "bg-status-success-bg text-status-success-fg border-emerald-200 hover:bg-emerald-100"
                : "bg-status-danger-bg text-status-danger-fg border-rose-200 hover:bg-rose-100"
            }`}
          >
            {isOpen ? "เปิดรับลงทะเบียนอยู่" : "ปิดรับลงทะเบียนชั่วคราว"}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
        {/* Current Join Code Display + Actions */}
        <div className="lg:col-span-5 space-y-1.5">
          <label className="block text-xs font-bold text-ink-secondary">
            รหัสเข้าห้องเรียน (A–Z, a–z, 0–9 ความยาว 6–16 ตัวอักษร • แยกพิมพ์ใหญ่–เล็ก)
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              maxLength={JOIN_CODE_MAX_LENGTH}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={joinCode}
              onChange={(e) => {
                setJoinCode(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="กรอกหรือกดสุ่มรหัสเข้าห้องเรียน"
              className="flex-1 min-w-0 p-2.5 rounded-xl border border-hairline bg-canvas/50 font-mono text-sm font-bold tracking-wider focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <button
              type="button"
              onClick={handleCopy}
              disabled={!joinCode}
              title="คัดลอกรหัสห้อง"
              className="inline-flex items-center gap-1 px-3 py-2.5 rounded-xl text-xs font-semibold bg-surface hover:bg-surface-tonal border border-hairline text-ink-secondary cursor-pointer shrink-0"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">คัดลอกแล้ว</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>คัดลอก</span>
                </>
              )}
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => setShowRegenerateConfirm(true)}
              title="สุ่มรหัสใหม่"
              className="inline-flex items-center gap-1 px-3 py-2.5 rounded-xl text-xs font-semibold bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 cursor-pointer shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>สุ่มใหม่</span>
            </button>
          </div>
        </div>

        {/* MOE Curriculum Code (Read-only for Instructor, Editable for Admin) */}
        <div className="lg:col-span-4 space-y-1.5">
          <label className="block text-xs font-bold text-ink-secondary flex items-center gap-1">
            <BookOpen className="w-3.5 h-3.5 text-primary" />
            <span>
              รหัสสาขาหลักสูตร สอศ.
              {!isAdmin && " (เฉพาะแอดมินแก้ไขได้)"}
            </span>
          </label>
          <input
            type="text"
            value={curriculumCode}
            disabled={!isAdmin}
            onChange={(e) => setCurriculumCode(e.target.value)}
            placeholder="เช่น 31903 หรือ 31903,31910"
            className={`w-full p-2.5 rounded-xl border border-hairline text-xs sm:text-sm font-mono ${
              isAdmin
                ? "bg-surface text-ink focus:outline-none focus:ring-2 focus:ring-primary"
                : "bg-canvas text-ink-muted cursor-not-allowed"
            }`}
          />
          {isAdmin && (
            <p className="text-[11px] text-ink-muted">
              ตัวเลข 5 หลัก (หลักที่ 3–7 ของรหัสนักศึกษา) คั่นหลายรหัสด้วยจุลภาคได้
            </p>
          )}
        </div>

        {/* Save Button */}
        <div className="lg:col-span-3 flex justify-end">
          <button
            type="button"
            disabled={isPending}
            onClick={() => submitSettings("SAVE")}
            className="w-full lg:w-auto px-5 py-2.5 rounded-full text-xs font-bold text-white bg-primary hover:bg-primary-hover shadow-sm transition cursor-pointer disabled:opacity-60"
          >
            {isPending ? "กำลังบันทึก..." : "บันทึกการตั้งค่ารหัสห้อง"}
          </button>
        </div>
      </div>

      {/* Admin-only Major Name editor */}
      {isAdmin && (
        <div className="pt-3 border-t border-hairline flex flex-col sm:flex-row sm:items-center gap-3 text-xs">
          <label className="font-semibold text-ink-secondary shrink-0">
            ชื่อสาขางานที่แสดงในระบบ:
          </label>
          <input
            type="text"
            maxLength={120}
            value={majorName}
            onChange={(e) => setMajorName(e.target.value)}
            className="flex-1 max-w-md p-2 rounded-xl border border-hairline bg-surface text-xs"
          />
        </div>
      )}
    </div>
  );
}
