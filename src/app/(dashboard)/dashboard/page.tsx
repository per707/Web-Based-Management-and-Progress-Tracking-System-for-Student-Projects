import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import {
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  Clock,
  AlertCircle,
  Users,
  FileCheck2,
  Lock,
  ArrowRight,
  ShieldCheck,
  FileText,
  Megaphone,
  Pin,
  Layers,
  Sparkles,
  Check,
  AlertTriangle,
} from "lucide-react";
import { getStatusBadge } from "@/lib/workflow";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  // Student Dashboard
  if (user.role === "STUDENT") {
    const membership = user.groupMemberships[0];
    const group = membership?.group;

    if (!group) {
      return (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center max-w-xl mx-auto shadow-sm">
          <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto mb-4">
            <Users className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-800 mb-2">คุณยังไม่มีกลุ่มโครงงาน</h2>
          <p className="text-sm text-slate-500 mb-6">
            เริ่มต้นโดยการสร้างกลุ่มโครงงานใหม่ หรือรอรับคำเชิญจากเพื่อนร่วมชั้น
          </p>
          <Link
            href="/group"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-white bg-indigo-600 hover:bg-indigo-700 transition shadow-sm"
          >
            ไปที่หน้าจัดการกลุ่ม
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      );
    }

    // Load group details, submissions and chapters in parallel
    const [chapters, tk2SubmissionsCount] = await Promise.all([
      prisma.deliverableTask.findMany({
        where: { category: { code: "CHAPTERS" } },
        orderBy: { sequence: "asc" },
        include: {
          submissions: {
            where: { groupId: group.id },
            include: { submittedBy: true },
          },
        },
      }),
      prisma.submission.count({
        where: {
          groupId: group.id,
          task: { code: "TK2" },
          status: "APPROVED",
        },
      }),
    ]);

    const hasAdvisorLocked = Boolean(group.isLocked && group.advisorId);
    const isPendingAdvisor = group.status === "PENDING_ADVISOR" || Boolean(group.advisorId && !group.isLocked);
    const isDefensePassed = group.topicDefense?.status === "PASSED";
    const approvedChaptersCount = chapters.filter(
      (c) => c.submissions[0]?.status === "APPROVED"
    ).length;

    // Calculate overall progress percentage
    let progressScore = 0;
    if (hasAdvisorLocked) progressScore += 20;
    if (isDefensePassed) progressScore += 20;
    progressScore += Math.round((approvedChaptersCount / 5) * 40);
    progressScore += Math.round((Math.min(tk2SubmissionsCount, 18) / 18) * 20);

    return (
      <div className="space-y-6">
        {/* Project Header Banner */}
        <div className="bg-gradient-to-r from-indigo-950 via-indigo-900 to-blue-900 rounded-2xl md:rounded-3xl p-5 md:p-7 text-white shadow-md relative overflow-hidden border border-indigo-800/40">
          <div className="relative z-10">
            <div className="flex flex-wrap items-center justify-between gap-2.5 mb-2.5">
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-white/15 backdrop-blur-sm border border-white/10">
                รหัสโครงงาน: {group.projectCode || "รออนุมัติ"}
              </span>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold ${
                  group.topicDefense?.status === "PASSED"
                    ? "bg-emerald-400 text-slate-950"
                    : group.topicDefense?.status === "REVISION_REQUIRED"
                    ? "bg-rose-400 text-slate-950"
                    : group.advisorId && group.isLocked
                    ? "bg-amber-400 text-slate-950"
                    : "bg-white/20 text-white"
                }`}
              >
                {group.topicDefense?.status === "PASSED"
                  ? "✓ ผ่านสอบหัวข้อแล้ว"
                  : group.topicDefense?.status === "REVISION_REQUIRED"
                  ? "⚠️ ผลสอบ: ให้สอบแก้ตัว"
                  : group.advisorId && group.isLocked
                  ? "⏰ พร้อมสอบหัวข้อ (ดูวันสอบที่บอร์ด)"
                  : "รอจับกลุ่ม/ที่ปรึกษา"}
              </span>
            </div>
            <h2 className="text-xl md:text-2xl font-black tracking-tight leading-snug mb-1">
              {group.titleTh}
            </h2>
            {group.titleEn && (
              <p className="text-xs md:text-sm text-indigo-200 font-light mb-3">{group.titleEn}</p>
            )}

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 border-t border-indigo-800/60 text-xs">
              <div>
                <span className="text-indigo-300">อาจารย์ที่ปรึกษา: </span>
                <strong className="text-white font-medium">
                  {group.advisor?.name || "ยังไม่มีที่ปรึกษา"}
                </strong>
              </div>
              <div>
                <span className="text-indigo-300">สมาชิกในกลุ่ม: </span>
                <strong className="text-white font-medium">
                  {group.members.map((m: any) => m.user.name).join(", ")}
                </strong>
              </div>
            </div>
          </div>
        </div>

        {/* Project Roadmap Stepper (Connected Timeline Stepper) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 md:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5 uppercase tracking-wide">
              <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
              เส้นทางความก้าวหน้าของโครงงาน (Project Roadmap)
            </span>
            <span className="text-[11px] font-semibold text-slate-500">
              {isDefensePassed && approvedChaptersCount === 5
                ? "พร้อมสอบจบโครงงาน 🎉"
                : isDefensePassed
                ? `ผ่านแล้ว ${approvedChaptersCount}/5 บท`
                : hasAdvisorLocked
                ? "อยู่ในช่วงสอบหัวข้อ"
                : isPendingAdvisor
                ? "รออาจารย์ตอบรับที่ปรึกษา ⏰"
                : "อยู่ระหว่างจัดกลุ่มและเลือกที่ปรึกษา"}
            </span>
          </div>

          {/* Connected Timeline Track */}
          <div className="overflow-x-auto pb-2 pt-2 scrollbar-none snap-x">
            <div className="min-w-[620px] md:min-w-0 relative flex items-start justify-between">
              {/* Connecting Background Line: runs through center of the 5 nodes */}
              <div className="absolute top-4 left-[10%] right-[10%] h-0.5 bg-slate-200 -z-0" />

              {/* Active / Completed Colored Segments */}
              {/* Segment 1 -> 2 */}
              <div
                className={`absolute top-4 left-[10%] w-[20%] h-0.5 transition-all duration-500 -z-0 ${
                  hasAdvisorLocked ? "bg-emerald-500" : "bg-transparent"
                }`}
              />
              {/* Segment 2 -> 3 */}
              <div
                className={`absolute top-4 left-[30%] w-[20%] h-0.5 transition-all duration-500 -z-0 ${
                  isDefensePassed ? "bg-emerald-500" : "bg-transparent"
                }`}
              />
              {/* Segment 3 -> 4 */}
              <div
                className={`absolute top-4 left-[50%] w-[20%] h-0.5 transition-all duration-500 -z-0 ${
                  approvedChaptersCount === 5 ? "bg-emerald-500" : "bg-transparent"
                }`}
              />
              {/* Segment 4 -> 5 */}
              <div
                className={`absolute top-4 left-[70%] w-[20%] h-0.5 transition-all duration-500 -z-0 ${
                  isDefensePassed && approvedChaptersCount === 5 ? "bg-emerald-500" : "bg-transparent"
                }`}
              />

              {/* Node 1: จัดกลุ่ม & ที่ปรึกษา */}
              <Link
                href="/group"
                className="flex-1 flex flex-col items-center text-center relative z-10 px-1 group"
              >
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ring-4 ring-white shadow-xs transition-transform group-hover:scale-110 ${
                    hasAdvisorLocked
                      ? "bg-emerald-500 text-white"
                      : isPendingAdvisor
                      ? "bg-amber-500 text-white ring-amber-100 animate-pulse"
                      : "bg-indigo-600 text-white ring-indigo-100"
                  }`}
                >
                  {hasAdvisorLocked ? (
                    <Check className="w-4 h-4 stroke-[3]" />
                  ) : isPendingAdvisor ? (
                    <Clock className="w-4 h-4" />
                  ) : (
                    <span>1</span>
                  )}
                </div>
                <span className="text-[10px] font-bold text-slate-400 mt-2 uppercase">ขั้นที่ 1</span>
                <strong className="text-xs font-bold text-slate-800 mt-0.5 group-hover:text-indigo-600">
                  จัดกลุ่ม & ที่ปรึกษา
                </strong>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full mt-1.5 ${
                    hasAdvisorLocked
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : isPendingAdvisor
                      ? "bg-amber-50 text-amber-700 border border-amber-200"
                      : "bg-blue-50 text-blue-700 border border-blue-200"
                  }`}
                >
                  {hasAdvisorLocked
                    ? "มีที่ปรึกษาแล้ว ✓"
                    : isPendingAdvisor
                    ? "รออาจารย์ตอบรับ ⏰"
                    : "กำลังจัดกลุ่ม"}
                </span>
                <span className="text-[10px] font-medium text-indigo-600 mt-1 hover:underline">
                  จัดการกลุ่ม →
                </span>
              </Link>

              {/* Node 2: สอบนำเสนอหัวข้อ */}
              <Link
                href="/defense"
                className={`flex-1 flex flex-col items-center text-center relative z-10 px-1 group ${
                  !hasAdvisorLocked ? "pointer-events-none opacity-60" : ""
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ring-4 ring-white shadow-xs transition-transform group-hover:scale-110 ${
                    isDefensePassed
                      ? "bg-emerald-500 text-white"
                      : group.topicDefense?.status === "REVISION_REQUIRED"
                      ? "bg-rose-500 text-white ring-rose-100"
                      : hasAdvisorLocked
                      ? "bg-amber-500 text-white ring-amber-100 animate-pulse"
                      : "bg-white border-2 border-slate-300 text-slate-400"
                  }`}
                >
                  {isDefensePassed ? (
                    <Check className="w-4 h-4 stroke-[3]" />
                  ) : group.topicDefense?.status === "REVISION_REQUIRED" ? (
                    <AlertTriangle className="w-4 h-4" />
                  ) : hasAdvisorLocked ? (
                    <Clock className="w-4 h-4" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </div>
                <span className="text-[10px] font-bold text-slate-400 mt-2 uppercase">ขั้นที่ 2</span>
                <strong className="text-xs font-bold text-slate-800 mt-0.5 group-hover:text-indigo-600">
                  สอบนำเสนอหัวข้อ
                </strong>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full mt-1.5 ${
                    isDefensePassed
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : group.topicDefense?.status === "REVISION_REQUIRED"
                      ? "bg-rose-50 text-rose-700 border border-rose-200"
                      : hasAdvisorLocked
                      ? "bg-amber-50 text-amber-700 border border-amber-200"
                      : "bg-slate-100 text-slate-500 border border-slate-200"
                  }`}
                >
                  {isDefensePassed
                    ? "ผ่านสมบูรณ์ ✓"
                    : group.topicDefense?.status === "REVISION_REQUIRED"
                    ? "ต้องสอบแก้ตัว ⚠️"
                    : hasAdvisorLocked
                    ? "รอเข้าสอบตามนัด"
                    : "รอมีที่ปรึกษา"}
                </span>
                <span className="text-[10px] font-medium text-indigo-600 mt-1 hover:underline">
                  {isDefensePassed ? "ดูผลสอบ →" : "ดูวันสอบ →"}
                </span>
              </Link>

              {/* Node 3: รายงานบทที่ 1–5 */}
              <Link
                href={`/chapters/${chapters[0]?.code || "CH1"}`}
                className={`flex-1 flex flex-col items-center text-center relative z-10 px-1 group ${
                  !isDefensePassed ? "pointer-events-none opacity-60" : ""
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ring-4 ring-white shadow-xs transition-transform group-hover:scale-110 ${
                    approvedChaptersCount === 5
                      ? "bg-emerald-500 text-white"
                      : approvedChaptersCount > 0
                      ? "bg-blue-600 text-white ring-blue-100"
                      : isDefensePassed
                      ? "bg-indigo-600 text-white ring-indigo-100 animate-pulse"
                      : "bg-white border-2 border-slate-300 text-slate-400"
                  }`}
                >
                  {approvedChaptersCount === 5 ? (
                    <Check className="w-4 h-4 stroke-[3]" />
                  ) : !isDefensePassed ? (
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <FileText className="w-4 h-4" />
                  )}
                </div>
                <span className="text-[10px] font-bold text-slate-400 mt-2 uppercase">ขั้นที่ 3</span>
                <strong className="text-xs font-bold text-slate-800 mt-0.5 group-hover:text-indigo-600">
                  รายงานบทที่ 1–5
                </strong>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full mt-1.5 ${
                    approvedChaptersCount === 5
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : approvedChaptersCount > 0
                      ? "bg-blue-50 text-blue-700 border border-blue-200"
                      : isDefensePassed
                      ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                      : "bg-slate-100 text-slate-500 border border-slate-200"
                  }`}
                >
                  {isDefensePassed ? `ผ่านแล้ว ${approvedChaptersCount}/5 บท` : "ล็อก (รอสอบหัวข้อ)"}
                </span>
                <span className="text-[10px] font-medium text-indigo-600 mt-1 hover:underline">
                  ส่งเล่มรายงาน →
                </span>
              </Link>

              {/* Node 4: ทค.2 (18 สัปดาห์) */}
              <Link
                href="/tk2"
                className={`flex-1 flex flex-col items-center text-center relative z-10 px-1 group ${
                  !isDefensePassed ? "pointer-events-none opacity-60" : ""
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ring-4 ring-white shadow-xs transition-transform group-hover:scale-110 ${
                    !isDefensePassed
                      ? "bg-white border-2 border-slate-300 text-slate-400"
                      : tk2SubmissionsCount >= 18
                      ? "bg-emerald-500 text-white"
                      : "bg-indigo-600 text-white ring-indigo-100"
                  }`}
                >
                  {!isDefensePassed ? (
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                  ) : tk2SubmissionsCount >= 18 ? (
                    <Check className="w-4 h-4 stroke-[3]" />
                  ) : (
                    <Clock className="w-4 h-4" />
                  )}
                </div>
                <span className="text-[10px] font-bold text-slate-400 mt-2 uppercase">ขั้นที่ 4</span>
                <strong className="text-xs font-bold text-slate-800 mt-0.5 group-hover:text-indigo-600">
                  ทค.2 (18 สัปดาห์)
                </strong>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full mt-1.5 ${
                    isDefensePassed
                      ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                      : "bg-slate-100 text-slate-500 border border-slate-200"
                  }`}
                >
                  {isDefensePassed ? `ผ่านแล้ว ${tk2SubmissionsCount} สัปดาห์` : "ล็อก (รอสอบหัวข้อ)"}
                </span>
                <span className="text-[10px] font-medium text-indigo-600 mt-1 hover:underline">
                  ส่งงานรายสัปดาห์ →
                </span>
              </Link>

              {/* Node 5: สอบจบ & เล่มสมบูรณ์ */}
              <div className="flex-1 flex flex-col items-center text-center relative z-10 px-1 opacity-60">
                <div className="w-8 h-8 rounded-full bg-white border-2 border-slate-300 text-slate-400 flex items-center justify-center text-xs ring-4 ring-white shadow-xs">
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                </div>
                <span className="text-[10px] font-bold text-slate-400 mt-2 uppercase">ขั้นที่ 5</span>
                <strong className="text-xs font-bold text-slate-800 mt-0.5">สอบจบ & เล่มสมบูรณ์</strong>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full mt-1.5 bg-slate-100 text-slate-500 border border-slate-200">
                  รอผ่านครบ 5 บท
                </span>
                <span className="text-[10px] text-slate-400 mt-1">ขั้นตอนสุดท้าย</span>
              </div>
            </div>
          </div>
        </div>

        {/* Sequential Prerequisite: Chapters 1-5 Stepper */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 md:p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-800">
                ความก้าวหน้าเอกสารโครงงาน (บทที่ 1–5)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                การส่งงานเรียงลำดับ $1 \rightarrow 2 \rightarrow 3 \rightarrow 4 \rightarrow 5$ ปลดล็อกต่อเมื่อบทก่อนหน้าได้รับอนุมัติผ่านสมบูรณ์
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1 rounded-full border border-slate-200/80">
                ผ่านแล้ว {approvedChaptersCount} / 5 บท
              </span>
            </div>
          </div>

          <div className="flex md:grid md:grid-cols-5 gap-3 overflow-x-auto pb-2 scrollbar-none snap-x">
            {chapters.map((ch, idx) => {
              const sub = ch.submissions[0];
              const status = sub?.status || "DRAFT";
              const isApproved = status === "APPROVED";
              const isLocked = !isDefensePassed || (idx > 0 && chapters[idx - 1].submissions[0]?.status !== "APPROVED");
              const badge = getStatusBadge(isLocked ? "LOCKED" : status);

              return (
                <Link
                  key={ch.id}
                  href={`/chapters/${ch.code}`}
                  className={`min-w-[170px] sm:min-w-[190px] md:min-w-0 snap-start shrink-0 flex-1 p-4 rounded-xl border flex flex-col justify-between transition-all hover:shadow-md ${
                    isLocked
                      ? "bg-slate-50/70 border-slate-200 opacity-80"
                      : isApproved
                      ? "bg-emerald-50/40 border-emerald-200"
                      : "bg-white border-indigo-200 ring-1 ring-indigo-50"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-extrabold text-indigo-900">
                        บทที่ {ch.sequence}
                      </span>
                      {isLocked ? (
                        <Lock className="w-3.5 h-3.5 text-slate-400" />
                      ) : isApproved ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Clock className="w-3.5 h-3.5 text-amber-500" />
                      )}
                    </div>
                    <p className="text-xs font-bold text-slate-800 line-clamp-2 mb-3">
                      {ch.title.split(":")[1] || ch.title}
                    </p>
                  </div>

                  <span
                    className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded border text-center ${badge.colorClass}`}
                  >
                    {badge.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Quick Link to TK2 */}
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="px-2 py-0.5 rounded bg-blue-200 text-blue-900 text-[10px] font-bold">
              ทค.2 รายสัปดาห์
            </span>
            <h4 className="text-base font-bold text-blue-950 mt-1">
              แบบรายงานความก้าวหน้ารายสัปดาห์ (18 สัปดาห์)
            </h4>
            <p className="text-xs text-blue-800 mt-0.5">
              ส่งได้เฉพาะสัปดาห์ปัจจุบัน และขาดส่งหากเลยกำหนดเวลา (ตรวจ 2 ด่าน)
            </p>
          </div>
          <Link
            href="/tk2"
            className="px-5 py-2.5 rounded-xl font-bold text-xs bg-blue-600 hover:bg-blue-700 text-white transition shadow-sm flex items-center gap-2"
          >
            <span>เปิดหน้าส่งงาน ทค.2</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    );
  }

  // Advisor Dashboard
  if (user.role === "ADVISOR") {
    const pendingReviews = await prisma.submission.findMany({
      where: {
        status: "SUBMITTED_TIER1",
        group: { advisorId: user.id },
      },
      include: {
        group: true,
        task: true,
        submittedBy: true,
      },
      orderBy: { submittedAt: "asc" },
    });

    const advisedGroups = await prisma.projectGroup.findMany({
      where: {
        advisorId: user.id,
        isLocked: true, // Only officially accepted & locked groups
      },
      include: {
        members: { include: { user: true } },
        topicDefense: true,
      },
      orderBy: { createdAt: "desc" },
    });

    const pendingRequests = await prisma.projectGroup.findMany({
      where: {
        advisorId: user.id,
        status: "PENDING_ADVISOR",
        isLocked: false,
      },
      include: {
        members: { include: { user: true } },
      },
      orderBy: { updatedAt: "desc" },
    });

    const recentAnnouncements = await prisma.announcement.findMany({
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
      take: 2,
      include: { author: true },
    });

    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-black text-slate-800">แดชบอร์ดอาจารย์ที่ปรึกษา</h2>
          <p className="text-xs text-slate-500">คิวตรวจด่าน 1 และโครงงานที่อยู่ในความดูแลของท่าน</p>
        </div>

        {/* Announcements from Course Instructor */}
        {recentAnnouncements.length > 0 && (
          <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200/90 rounded-2xl p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center shadow-xs">
                  <Megaphone className="w-4 h-4" />
                </span>
                <span className="text-xs font-bold text-amber-950 uppercase tracking-wide">
                  ประกาศจากอาจารย์ประจำวิชา
                </span>
              </div>
              <Link
                href="/announcements"
                className="text-xs font-bold text-amber-800 hover:text-amber-950 flex items-center gap-1 hover:underline"
              >
                ดูกระดานประกาศทั้งหมด <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {recentAnnouncements.map((a) => (
                <div
                  key={a.id}
                  className="bg-white/90 p-3 rounded-xl border border-amber-200/70 text-xs shadow-2xs space-y-1"
                >
                  <span className="font-bold text-slate-800 line-clamp-1">{a.title}</span>
                  <p className="text-slate-600 line-clamp-2 leading-relaxed">{a.content}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Pending Reviews Card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-amber-500 animate-pulse" />
              <h3 className="text-base font-bold text-slate-800">
                คิวตรวจด่าน 1 ที่รอดำเนินการ ({pendingReviews.length} รายการ)
              </h3>
            </div>
            <Link
              href="/review/tier1"
              className="text-xs text-indigo-600 font-bold hover:underline flex items-center gap-1"
            >
              ดูทั้งหมด <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {pendingReviews.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-400">
              ไม่มีงานค้างตรวจในด่านที่ 1 ขณะนี้
            </div>
          ) : (
            <div className="space-y-3">
              {pendingReviews.map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-xl border border-slate-200 hover:border-indigo-300 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50"
                >
                  <div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-100 text-indigo-800">
                      {item.group.projectCode}
                    </span>
                    <h4 className="text-sm font-bold text-slate-800 mt-1">
                      {item.task.title} {item.weekNumber ? `(สัปดาห์ที่ ${item.weekNumber})` : ""}
                    </h4>
                    <p className="text-xs text-slate-500">
                      {item.group.titleTh} • ผู้ส่ง: {item.submittedBy?.name}
                    </p>
                  </div>

                  <Link
                    href={`/review/tier1`}
                    className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 transition"
                  >
                    ตรวจงานนี้
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Pending Advisor Requests Card */}
        {pendingRequests.length > 0 && (
          <div className="bg-gradient-to-r from-amber-50 to-yellow-50 border border-amber-300 rounded-2xl p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-amber-500 animate-pulse" />
                <h3 className="text-base font-bold text-amber-950">
                  คำขอเป็นที่ปรึกษาที่รอการตอบรับจากท่าน ({pendingRequests.length} กลุ่ม)
                </h3>
              </div>
              <Link
                href="/advisor/requests"
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-xs transition flex items-center gap-1.5"
              >
                <span>พิจารณาคำขอ</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <p className="text-xs text-amber-800">
              มีกลุ่มนักศึกษายื่นขอแต่งตั้งท่านเป็นที่ปรึกษาโครงงาน โปรดพิจารณาตอบรับหรือปฏิเสธในระบบ
            </p>
          </div>
        )}

        {/* Advised Groups List (Accepted only) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-slate-800">
              โครงงานในความดูแลที่ตอบรับแล้ว ({advisedGroups.length} กลุ่ม)
            </h3>
            <Link
              href="/advisor/requests"
              className="text-xs text-purple-700 font-bold hover:underline flex items-center gap-1"
            >
              จัดการโครงงานทั้งหมด <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {advisedGroups.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-400 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
              ยังไม่มีโครงงานที่ตอบรับเป็นที่ปรึกษาในขณะนี้
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {advisedGroups.map((g) => (
                <div key={g.id} className="p-4 rounded-xl border border-slate-200 hover:border-purple-300 transition bg-white">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-indigo-700">{g.projectCode}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
                      ตอบรับแล้ว ✓
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-800 line-clamp-2 mt-1">{g.titleTh}</h4>
                  <p className="text-xs text-slate-500 mt-2">
                    สมาชิก: {g.members.map((m) => m.user.name).join(", ")}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Course Instructor Dashboard
  if (user.role === "INSTRUCTOR") {
    const tier2Pending = await prisma.submission.findMany({
      where: { status: "SUBMITTED_TIER2" },
      include: {
        group: { include: { advisor: true } },
        task: true,
        submittedBy: true,
      },
      orderBy: { submittedAt: "asc" },
      take: 20,
    });

    const tier2PendingTotalCount = await prisma.submission.count({
      where: { status: "SUBMITTED_TIER2" },
    });

    // Groups eligible for topic defense that haven't passed yet
    const pendingDefenseGroupsCount = await prisma.projectGroup.count({
      where: {
        advisorId: { not: null },
        isLocked: true,
        OR: [
          { topicDefense: null },
          { topicDefense: { status: { not: "PASSED" } } },
        ],
      },
    });

    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-black text-slate-800">แดชบอร์ดอาจารย์ประจำวิชา</h2>
          <p className="text-xs text-slate-500">
            ตรวจด่านสุดท้าย (Tier 2), อนุมัติผ่านสมบูรณ์, จัดตารางสอบ และบริหารจัดการภาคเรียน
          </p>
        </div>

        {/* Top Metric Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <span className="text-xs font-bold text-slate-500">คิวตรวจด่านสุดท้าย (ด่าน 2)</span>
            <div className="text-3xl font-black text-blue-600 mt-2">{tier2PendingTotalCount}</div>
            <p className="text-xs text-slate-400 mt-1">งานที่ผ่านด่าน 1 มาแล้วและรอท่านอนุมัติ</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <span className="text-xs font-bold text-slate-500">กลุ่มรอลงผลสอบหัวข้อ</span>
            <div className="text-3xl font-black text-amber-600 mt-2">{pendingDefenseGroupsCount}</div>
            <p className="text-xs text-slate-400 mt-1">กลุ่มมีที่ปรึกษาแล้วที่รอท่านอนุมัติผลสอบ</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <span className="text-xs font-bold text-slate-500">ภาคเรียนปัจจุบัน</span>
            <div className="text-xl font-black text-emerald-600 mt-2">ภาคเรียนที่ 1/2569</div>
            <p className="text-xs text-slate-400 mt-1">สัปดาห์ที่ 4 จาก 18 สัปดาห์</p>
          </div>
        </div>

        {/* Pending Final Approvals */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-slate-800">
              คิวตรวจด่าน 2 ที่รออนุมัติ ({tier2PendingTotalCount} รายการ)
            </h3>
            <Link
              href="/review/tier2"
              className="text-xs text-indigo-600 font-bold hover:underline flex items-center gap-1"
            >
              เปิดหน้าตรวจด่าน 2 <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {tier2Pending.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-400">
              ไม่มีงานที่รอการตรวจด่าน 2 ในขณะนี้
            </div>
          ) : (
            <div className="space-y-3">
              {tier2Pending.map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50"
                >
                  <div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800">
                      {item.group.projectCode}
                    </span>
                    <h4 className="text-sm font-bold text-slate-800 mt-1">
                      {item.task.title}
                    </h4>
                    <p className="text-xs text-slate-500">
                      {item.group.titleTh} • ที่ปรึกษา: {item.group.advisor?.name}
                    </p>
                  </div>
                  <Link
                    href="/review/tier2"
                    className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 transition"
                  >
                    ตรวจงานด่าน 2
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Admin Dashboard (Strictly Master Data & System Management, NO deliverable grading)
  if (user.role === "ADMIN") {
    const studentCount = await prisma.user.count({ where: { role: "STUDENT" } });
    const teacherCount = await prisma.user.count({ where: { role: { in: ["ADVISOR", "INSTRUCTOR"] } } });
    const groupCount = await prisma.projectGroup.count();

    return (
      <div className="space-y-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-600" />
            <span className="text-xs font-bold text-rose-700 uppercase tracking-wider">
              ผู้ดูแลระบบ (System Administrator)
            </span>
          </div>
          <h2 className="text-xl font-black text-slate-800 mt-0.5">ภาพรวมการดูแลระบบ</h2>
          <p className="text-xs text-slate-500">
            จัดการรายชื่อนักศึกษาและอาจารย์ (Admin ไม่มีสิทธิ์เกี่ยวกับชิ้นงานหรือการตรวจ)
          </p>
        </div>

        {/* Notice Banner */}
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-rose-600 shrink-0" />
          <div>
            <strong className="font-bold">ขอบเขตอำนาจหน้าที่ของ Admin:</strong>
            <p className="mt-0.5">
              ผู้ดูแลระบบมีหน้าที่จัดการฐานข้อมูลรายชื่อนักศึกษา อาจารย์ และดูแลโครงสร้างพื้นฐานของระบบเท่านั้น ไม่สามารถเข้าถึงหรือตรวจชิ้นงานเอกสารโครงงานใดๆ ได้
            </p>
          </div>
        </div>

        {/* Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <span className="text-xs font-bold text-slate-500">จำนวนนักศึกษาในระบบ</span>
            <div className="text-3xl font-black text-indigo-600 mt-2">{studentCount} คน</div>
            <Link
              href="/admin/students"
              className="text-xs text-indigo-600 font-bold hover:underline inline-flex items-center gap-1 mt-2"
            >
              จัดการรายชื่อนักศึกษา <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <span className="text-xs font-bold text-slate-500">จำนวนอาจารย์ในระบบ</span>
            <div className="text-3xl font-black text-purple-600 mt-2">{teacherCount} ท่าน</div>
            <Link
              href="/admin/teachers"
              className="text-xs text-purple-600 font-bold hover:underline inline-flex items-center gap-1 mt-2"
            >
              จัดการรายชื่ออาจารย์ <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <span className="text-xs font-bold text-slate-500">กลุ่มโครงงานทั้งหมด</span>
            <div className="text-3xl font-black text-emerald-600 mt-2">{groupCount} กลุ่ม</div>
            <p className="text-xs text-slate-400 mt-2">ภาคเรียนที่ 1/2569</p>
          </div>
        </div>
      </div>
    );
  }

  return null;
}

