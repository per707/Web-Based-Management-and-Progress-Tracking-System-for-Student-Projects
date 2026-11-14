"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { instructorRecordTopicDefenseAction } from "@/actions/groupAndDefenseActions";
import {
  CalendarCheck,
  Calendar,
  Clock,
  CheckCircle,
  AlertTriangle,
  Lock,
  ArrowRight,
  Bell,
  Sparkles,
  FileText,
  UserCheck,
  Megaphone,
  CheckCircle2,
  XCircle,
  RotateCcw,
} from "lucide-react";

interface DefenseClientViewProps {
  user: any;
  group: any;
  eligibleGroups?: any[];
  examAnnouncements?: any[];
  examSchedules?: any[];
}

export function DefenseClientView({
  user,
  group,
  eligibleGroups = [],
  examAnnouncements = [],
  examSchedules = [],
}: DefenseClientViewProps) {
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filter for Instructor view
  const [activeFilter, setActiveFilter] = useState<"ALL" | "PENDING" | "REVISION" | "PASSED">("ALL");
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [revisionNote, setRevisionNote] = useState<string>("");

  const defense = group?.topicDefense;
  const isDefensePassed = defense?.status === "PASSED";
  const isRevisionRequired = defense?.status === "REVISION_REQUIRED";

  const handleRecordDefense = (groupId: string, status: "PASSED" | "REVISION_REQUIRED", note?: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);

    const formData = new FormData();
    formData.append("groupId", groupId);
    formData.append("status", status);
    if (note) formData.append("examNote", note);

    startTransition(async () => {
      const res = await instructorRecordTopicDefenseAction(formData);
      if (res?.error) {
        setErrorMsg(res.error);
      } else {
        setSuccessMsg(
          status === "PASSED"
            ? "บันทึกผล: อนุมัติผ่านการสอบหัวข้อเรียบร้อย (ระบบปลดล็อกขั้นตอนถัดไปแล้ว)"
            : "บันทึกผล: แจ้งให้นักศึกษาปรับปรุงแก้ไขและนัดสอบแก้ตัวใหม่เรียบร้อยแล้ว"
        );
        setEditingGroupId(null);
        setRevisionNote("");
      }
    });
  };

  const filteredGroups = eligibleGroups.filter((g) => {
    const st = g.topicDefense?.status;
    if (activeFilter === "PASSED") return st === "PASSED";
    if (activeFilter === "REVISION") return st === "REVISION_REQUIRED";
    if (activeFilter === "PENDING") return !st || st === "PENDING_EXAM" || st === "REQUESTED";
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-indigo-600" />
          <span className="text-xs font-bold text-indigo-700 uppercase tracking-wider">
            ด่านประตูด่านแรก (Topic Defense Gate)
          </span>
        </div>
        <h2 className="text-2xl font-black text-slate-800 tracking-tight mt-0.5">
          การสอบนำเสนอหัวข้อโครงงาน
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          นักศึกษาที่มีอาจารย์ที่ปรึกษาแล้ว ต้องเข้าสอบตามวัน/เวลาที่อาจารย์ประจำวิชากำหนด เมื่อสอบผ่านระบบจะปลดล็อกขั้นตอนถัดไปทั้งหมด
        </p>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* ======================= STUDENT VIEW ======================= */}
      {user.role === "STUDENT" && (
        <div className="space-y-6">
          {/* Case 1: No Group or No Advisor Yet */}
          {!group?.advisorId || !group.isLocked ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm">
              <div className="w-14 h-14 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                <Lock className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-slate-800 mb-1">
                ยังไม่ถึงขั้นตอนสอบนำเสนอหัวข้อ
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto mb-5 leading-relaxed">
                คุณต้องจับกลุ่มและเลือกอาจารย์ที่ปรึกษา จนกระทั่งอาจารย์กดยอมรับในระบบให้เรียบร้อยก่อน จึงจะมีสิทธิ์เข้าสอบนำเสนอหัวข้อ
              </p>
              <Link
                href="/group"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm"
              >
                <span>ไปยังหน้าจับกลุ่มและเลือกที่ปรึกษา</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : isDefensePassed ? (
            /* Case 2: Passed Defense */
            <div className="bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-200 rounded-3xl p-6 md:p-8 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-md">
                    <CheckCircle2 className="w-7 h-7" />
                  </div>
                  <div>
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-200 text-emerald-900">
                      ด่านที่ 1 ปลดล็อกแล้ว
                    </span>
                    <h3 className="text-xl font-black text-slate-800 mt-1">
                      ผ่านการสอบนำเสนอหัวข้อแล้ว 🎉
                    </h3>
                  </div>
                </div>

                <span className="text-xs text-emerald-800 font-semibold bg-white/80 px-3 py-1.5 rounded-xl border border-emerald-200">
                  อนุมัติโดยอาจารย์ประจำวิชา
                </span>
              </div>

              <p className="text-xs text-slate-600 max-w-2xl mb-5 leading-relaxed">
                ยินดีด้วยครับ กลุ่มโครงงานของคุณได้ผ่านการสอบนำเสนอหัวข้อเรียบร้อยแล้ว ระบบได้ปลดล็อกสิทธิ์การส่งเอกสารรายงาน บทที่ 1 และรายงานความก้าวหน้า ทค.2 (18 สัปดาห์) ให้กลุ่มของท่านเรียบร้อยแล้ว
              </p>

              {defense?.examNote && (
                <div className="p-4 rounded-2xl bg-white/90 border border-emerald-200 mb-6 text-xs text-slate-700">
                  <strong className="block font-bold text-emerald-950 mb-1">
                    บันทึก/ข้อเสนอแนะจากอาจารย์:
                  </strong>
                  <p className="whitespace-pre-wrap">{defense.examNote}</p>
                </div>
              )}

              <div className="flex flex-wrap gap-3">
                <Link
                  href="/chapters/CH1"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm"
                >
                  <FileText className="w-4 h-4" />
                  <span>เริ่มส่งรายงาน บทที่ 1</span>
                </Link>
                <Link
                  href="/tk2"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs text-emerald-900 bg-white border border-emerald-300 hover:bg-emerald-50 shadow-xs"
                >
                  <Calendar className="w-4 h-4" />
                  <span>ส่ง ทค.2 (รายงานความก้าวหน้ารายสัปดาห์)</span>
                </Link>
              </div>
            </div>
          ) : isRevisionRequired ? (
            /* Case 3: Revision Required / Re-exam */
            <div className="bg-gradient-to-br from-rose-50 via-amber-50 to-orange-50 border border-rose-300 rounded-3xl p-6 md:p-8 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-rose-500 text-white flex items-center justify-center shadow-md">
                    <AlertTriangle className="w-7 h-7" />
                  </div>
                  <div>
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-200 text-rose-900">
                      ต้องสอบแก้ตัว
                    </span>
                    <h3 className="text-xl font-black text-rose-950 mt-1">
                      ผลการสอบหัวข้อ: ให้ปรับปรุงแก้ไข / สอบแก้ตัว ⚠️
                    </h3>
                  </div>
                </div>
              </div>

              {/* Notice to Reschedule with Instructor */}
              <div className="p-4 rounded-2xl bg-rose-500 text-white mb-5 shadow-sm">
                <h4 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5 mb-1">
                  <Clock className="w-4 h-4" />
                  ข้อปฏิบัติสำคัญ:
                </h4>
                <p className="text-xs font-semibold leading-relaxed">
                  ให้นักศึกษานำข้อเสนอแนะไปปรับปรุงแก้ไข แล้ว<strong>นัดเวลากับอาจารย์ประจำวิชาใหม่</strong> เพื่อเข้าสอบนำเสนอหัวข้อรอบแก้ตัว (เมื่อสอบผ่านแล้ว อาจารย์ประจำวิชาจะกดอนุมัติในระบบเพื่อปลดล็อกขั้นตอนถัดไป)
                </p>
              </div>

              {defense?.examNote && (
                <div className="p-4 rounded-2xl bg-white border border-rose-200 mb-5 text-xs text-slate-800 shadow-2xs">
                  <strong className="block font-bold text-rose-900 mb-1">
                    ข้อเสนอแนะที่ต้องปรับปรุงจากคณะกรรมการ:
                  </strong>
                  <p className="whitespace-pre-wrap leading-relaxed">{defense.examNote}</p>
                </div>
              )}

              <div className="flex flex-wrap gap-3">
                <Link
                  href="/announcements"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-white text-slate-800 border border-slate-300 hover:bg-slate-50"
                >
                  <Megaphone className="w-4 h-4 text-indigo-600" />
                  <span>ดูกระดานประกาศข่าวสาร</span>
                </Link>
                <Link
                  href="/exam-schedule"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-white text-slate-800 border border-slate-300 hover:bg-slate-50"
                >
                  <Calendar className="w-4 h-4 text-indigo-600" />
                  <span>ดูตารางสอบของวิชา</span>
                </Link>
              </div>
            </div>
          ) : (
            /* Case 4: Eligible & Ready for Exam (Pending Instructor Result) */
            <div className="bg-white border border-slate-200 rounded-3xl p-6 md:p-8 shadow-sm space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <CalendarCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                      มีที่ปรึกษาแล้ว • มีสิทธิ์สอบ
                    </span>
                    <h3 className="text-xl font-black text-slate-800 mt-1">
                      พร้อมเข้าสอบนำเสนอหัวข้อโครงงาน
                    </h3>
                  </div>
                </div>

                <span className="text-xs font-bold px-3 py-1.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                  รอเข้าสอบตามกำหนดการวิชา
                </span>
              </div>

              {/* Group Summary */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-400 font-medium">รหัสกลุ่มโครงงาน:</span>
                  <p className="font-bold text-slate-800">{group.projectCode || "-"}</p>
                </div>
                <div>
                  <span className="text-slate-400 font-medium">ชื่อโครงงาน:</span>
                  <p className="font-bold text-slate-800">{group.titleTh}</p>
                </div>
                <div>
                  <span className="text-slate-400 font-medium">อาจารย์ที่ปรึกษา:</span>
                  <p className="font-bold text-indigo-700">{group.advisor?.name || "-"}</p>
                </div>
                <div>
                  <span className="text-slate-400 font-medium">สมาชิกในกลุ่ม:</span>
                  <p className="font-bold text-slate-800">
                    {group.members.map((m: any) => m.user?.name).join(", ")}
                  </p>
                </div>
              </div>

              {/* Instructions Guide */}
              <div className="p-5 rounded-2xl bg-indigo-50/70 border border-indigo-200 text-xs text-indigo-950 space-y-2.5">
                <h4 className="font-bold text-sm text-indigo-900 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                  แนวทางการเข้าสอบสำหรับนักศึกษา:
                </h4>
                <ol className="list-decimal list-inside space-y-1.5 text-indigo-900/90 leading-relaxed pl-1">
                  <li>
                    <strong>ไม่ต้องกดยื่นคำขอในระบบ</strong> — ทุกกลุ่มที่อาจารย์ที่ปรึกษากดยอมรับแล้ว มีสิทธิ์เข้าสอบโดยอัตโนมัติ
                  </li>
                  <li>
                    <strong>ตรวจสอบวัน เวลา และสถานที่สอบ</strong> ได้จาก <u>กระดานประกาศ</u> หรือ <u>ตารางสอบของวิชา</u> ด้านล่างนี้
                  </li>
                  <li>
                    เตรียมสไลด์นำเสนอและไปเข้าสอบตามวันเวลาที่อาจารย์ประจำวิชากำหนด
                  </li>
                  <li>
                    เมื่อสอบเสร็จเรียบร้อย <strong>อาจารย์ประจำวิชาจะเป็นผู้กดบันทึกผลการสอบในระบบ</strong> เพื่อปลดล็อกการส่งรายงานบทที่ 1 และ ทค.2 ต่อไป
                  </li>
                </ol>
              </div>

              {/* Quick links to announcements & schedules */}
              <div className="pt-2 flex flex-wrap gap-3">
                <Link
                  href="/announcements"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm"
                >
                  <Megaphone className="w-4 h-4" />
                  <span>ดูกระดานประกาศข่าวสาร</span>
                </Link>
                <Link
                  href="/exam-schedule"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 shadow-xs"
                >
                  <Calendar className="w-4 h-4 text-indigo-600" />
                  <span>ดูตารางสอบของวิชา</span>
                </Link>
              </div>
            </div>
          )}

          {/* Quick Notice Board Snippet for Students */}
          {(examAnnouncements.length > 0 || examSchedules.length > 0) && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
              <h4 className="text-xs font-bold text-slate-800 flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-indigo-600" />
                ประกาศและตารางสอบล่าสุดของวิชา
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {examAnnouncements.map((a: any) => (
                  <div key={a.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="font-bold text-slate-800 block mb-0.5">{a.title}</span>
                    <p className="text-slate-500 line-clamp-2">{a.content}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ======================= INSTRUCTOR / ADMIN VIEW ======================= */}
      {(user.role === "INSTRUCTOR" || user.role === "ADMIN") && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-black text-slate-800">
                  รายชื่อกลุ่มที่มีสิทธิ์สอบนำเสนอหัวข้อ ({eligibleGroups.length} กลุ่ม)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  ทุกกลุ่มที่มีที่ปรึกษาแล้วจะมีสิทธิ์เข้าสอบ เมื่อสอบนอกระบบเสร็จแล้ว ให้ท่านกดอนุมัติผลเพื่อปลดล็อกขั้นตอนถัดไปให้นักศึกษา
                </p>
              </div>

              {/* Filter Tabs */}
              <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-xl text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setActiveFilter("ALL")}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    activeFilter === "ALL"
                      ? "bg-white text-slate-800 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  ทั้งหมด ({eligibleGroups.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveFilter("PENDING")}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    activeFilter === "PENDING"
                      ? "bg-white text-indigo-700 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  รอลงผล (
                  {
                    eligibleGroups.filter(
                      (g) =>
                        !g.topicDefense?.status ||
                        g.topicDefense?.status === "PENDING_EXAM" ||
                        g.topicDefense?.status === "REQUESTED"
                    ).length
                  }
                  )
                </button>
                <button
                  type="button"
                  onClick={() => setActiveFilter("REVISION")}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    activeFilter === "REVISION"
                      ? "bg-white text-rose-700 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  ให้สอบแก้ตัว (
                  {
                    eligibleGroups.filter(
                      (g) => g.topicDefense?.status === "REVISION_REQUIRED"
                    ).length
                  }
                  )
                </button>
                <button
                  type="button"
                  onClick={() => setActiveFilter("PASSED")}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    activeFilter === "PASSED"
                      ? "bg-white text-emerald-700 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  ผ่านแล้ว (
                  {
                    eligibleGroups.filter((g) => g.topicDefense?.status === "PASSED")
                      .length
                  }
                  )
                </button>
              </div>
            </div>

            {/* Groups List */}
            {filteredGroups.length === 0 ? (
              <div className="text-center py-12 text-slate-400 text-xs">
                ไม่มีกลุ่มโครงงานในหมวดนี้
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                {filteredGroups.map((g) => {
                  const st = g.topicDefense?.status;
                  const isPassed = st === "PASSED";
                  const isRevision = st === "REVISION_REQUIRED";
                  const isEditingThis = editingGroupId === g.id;

                  return (
                    <div
                      key={g.id}
                      className={`p-5 rounded-2xl border transition-all ${
                        isPassed
                          ? "border-emerald-200 bg-emerald-50/20"
                          : isRevision
                          ? "border-rose-200 bg-rose-50/20"
                          : "border-slate-200 bg-white shadow-2xs"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black text-indigo-700">
                              {g.projectCode || "รอรหัส"}
                            </span>
                            <span
                              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                                isPassed
                                  ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                                  : isRevision
                                  ? "bg-rose-100 text-rose-800 border border-rose-200"
                                  : "bg-indigo-100 text-indigo-800 border border-indigo-200"
                              }`}
                            >
                              {isPassed
                                ? "✓ ผ่านการสอบหัวข้อแล้ว"
                                : isRevision
                                ? "⚠️ ให้ปรับปรุงแก้ไข / สอบแก้ตัว"
                                : "รอเข้าสอบ / ยังไม่ลงผล"}
                            </span>
                          </div>

                          <h4 className="text-base font-bold text-slate-800 mt-1">
                            {g.titleTh}
                          </h4>
                          {g.titleEn && (
                            <p className="text-xs text-slate-500 font-light">{g.titleEn}</p>
                          )}

                          <p className="text-xs text-slate-600 mt-2">
                            <span className="font-semibold text-slate-700">อาจารย์ที่ปรึกษา:</span>{" "}
                            {g.advisor?.name || "-"} •{" "}
                            <span className="font-semibold text-slate-700">สมาชิก:</span>{" "}
                            {g.members.map((m: any) => m.user?.name).join(", ")}
                          </p>
                        </div>
                      </div>

                      {/* Display Note if exists */}
                      {g.topicDefense?.examNote && (
                        <div className="mb-3 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                          <strong className="block font-semibold text-slate-800 mb-0.5">
                            บันทึกข้อเสนอแนะ:
                          </strong>
                          <p>{g.topicDefense.examNote}</p>
                        </div>
                      )}

                      {/* Instructor Action Buttons (Instructor Only - Admin is read-only) */}
                      {user.role === "INSTRUCTOR" && (
                        <div className="pt-3 border-t border-slate-100">
                          {isEditingThis ? (
                            <div className="p-4 rounded-xl bg-rose-50/70 border border-rose-200 space-y-3">
                              <h5 className="text-xs font-bold text-rose-900">
                                ระบุข้อเสนอแนะสำหรับการสอบแก้ตัว:
                              </h5>
                              <textarea
                                value={revisionNote}
                                onChange={(e) => setRevisionNote(e.target.value)}
                                rows={2}
                                placeholder="เช่น ปรับขอบเขตโครงงานในสไลด์ให้ชัดเจน และให้นัดวันสอบแก้ตัวกับอาจารย์ใหม่..."
                                className="w-full p-2.5 rounded-lg border border-rose-200 text-xs bg-white focus:outline-indigo-600"
                              />
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingGroupId(null);
                                    setRevisionNote("");
                                  }}
                                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-white"
                                >
                                  ยกเลิก
                                </button>
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() =>
                                    handleRecordDefense(g.id, "REVISION_REQUIRED", revisionNote)
                                  }
                                  className="px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-sm"
                                >
                                  {isPending ? "กำลังบันทึก..." : "ยืนยัน: ให้สอบแก้ตัว"}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <span className="text-[11px] text-slate-400">
                                {isPassed
                                  ? "ปลดล็อกบทที่ 1 และ ทค.2 เรียบร้อยแล้ว (สามารถเปลี่ยนผลได้หากจำเป็น)"
                                  : "กดอนุมัติเพื่อปลดล็อกงานขั้นถัดไปให้นักศึกษาทันที"}
                              </span>

                              <div className="flex items-center gap-2">
                                {!isPassed && (
                                  <button
                                    type="button"
                                    disabled={isPending}
                                    onClick={() => handleRecordDefense(g.id, "PASSED")}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm transition-all"
                                  >
                                    <CheckCircle2 className="w-4 h-4" />
                                    <span>อนุมัติผ่านการสอบหัวข้อ</span>
                                  </button>
                                )}

                                {!isRevision && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingGroupId(g.id);
                                      setRevisionNote(g.topicDefense?.examNote || "");
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-all"
                                  >
                                    <AlertTriangle className="w-4 h-4" />
                                    <span>ให้ปรับปรุงแก้ไข / สอบแก้ตัว</span>
                                  </button>
                                )}

                                {isPassed && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingGroupId(g.id);
                                      setRevisionNote(g.topicDefense?.examNote || "");
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-700 hover:bg-slate-100"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>แก้ไขผลการสอบ</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
