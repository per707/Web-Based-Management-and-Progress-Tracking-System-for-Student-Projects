"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { enrollStudentInNewTermAction } from "@/actions/registrationActions";
import { JOIN_CODE_MAX_LENGTH, validateJoinCodeFormat } from "@/lib/studentCode";
import { AlertTriangle, CheckCircle2, KeyRound } from "lucide-react";

interface EnrollNewTermBoxProps {
  currentTrackLabel?: string | null;
  activeTermLabel?: string | null;
}

export function EnrollNewTermBox({
  currentTrackLabel,
  activeTermLabel,
}: EnrollNewTermBoxProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [joinCode, setJoinCode] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const validationErr = validateJoinCodeFormat(joinCode);
    if (validationErr) {
      setErrorMsg(validationErr);
      return;
    }

    const fd = new FormData();
    fd.append("joinCode", joinCode);

    startTransition(async () => {
      const res = await enrollStudentInNewTermAction(fd);
      if (res?.error) {
        setErrorMsg(res.error);
        return;
      }
      if (res?.success) {
        setSuccessMsg(`ย้ายเข้าห้องเรียน ${res.trackLabel} เรียบร้อยแล้ว`);
        setJoinCode("");
        router.refresh();
      }
    });
  };

  return (
    <div className="p-4 rounded-2xl bg-canvas/80 border border-hairline text-left space-y-3">
      <div className="flex items-start gap-2.5">
        <KeyRound className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <div className="text-xs space-y-0.5">
          <div className="font-bold text-ink">
            เข้าร่วมห้องเรียนภาคเรียนปัจจุบัน
            {activeTermLabel ? ` (${activeTermLabel})` : ""}
          </div>
          <p className="text-ink-muted">
            {currentTrackLabel
              ? `บัญชีของคุณสังกัด ${currentTrackLabel} หากลงทะเบียนเรียนในภาคเรียนใหม่ สามารถกรอกรหัสเข้าห้องเรียนที่ได้รับจากอาจารย์ประจำวิชาเพื่อย้ายเข้ากลุ่มเรียนปัจจุบันได้`
              : "กรอกรหัสเข้าห้องเรียนที่ได้รับจากอาจารย์ประจำวิชา เพื่อผูกบัญชีเข้ากับสาขาในภาคเรียนปัจจุบัน"}
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          maxLength={JOIN_CODE_MAX_LENGTH}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          value={joinCode}
          onChange={(e) => {
            setJoinCode(e.target.value);
            if (errorMsg) setErrorMsg(null);
          }}
          placeholder="กรอกรหัสเข้าห้องเรียนที่ได้รับจากอาจารย์ประจำวิชา"
          className="flex-1 p-2.5 rounded-xl border border-hairline bg-surface font-mono text-xs tracking-wider focus:outline-none focus:ring-2 focus:ring-primary"
        />
        <button
          type="submit"
          disabled={isPending || !joinCode.trim()}
          className="px-4 py-2.5 rounded-full text-xs font-semibold text-white bg-primary hover:bg-primary-hover disabled:opacity-60 transition cursor-pointer shrink-0"
        >
          {isPending ? "กำลังบันทึก..." : "เข้าร่วมห้องเรียน"}
        </button>
      </form>
    </div>
  );
}
