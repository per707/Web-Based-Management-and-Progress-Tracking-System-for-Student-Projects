"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import {
  FolderOpen,
  Search,
  Users,
  UserCheck,
  CheckCircle2,
  Clock,
  ArrowRight,
} from "lucide-react";

interface ProjectsDirectoryClientViewProps {
  userRole: string;
  userName?: string;
  projects: any[];
  advisorsList?: { id: string; name: string }[];
}

// Robust Unicode (NFC) & Whitespace normalizer for Thai and English text search
function normalizeSearchText(str?: string | null): string {
  if (!str) return "";
  return str
    .normalize("NFC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function ProjectsDirectoryClientView({
  userRole,
  projects,
  advisorsList = [],
}: ProjectsDirectoryClientViewProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedAdvisor, setSelectedAdvisor] = useState<string>("ALL");
  const [selectedDefenseStatus, setSelectedDefenseStatus] = useState<string>("ALL");
  const [selectedTrack, setSelectedTrack] = useState<string>("ALL");

  const isAdvisor = userRole === "ADVISOR";
  const isInstructorOrAdmin =
    userRole === "INSTRUCTOR" || userRole === "ADMIN" || userRole === "DEPT_HEAD";

  const trackOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of projects) {
      if (p.track?.code) {
        const lvl = p.track.level === "PVS" ? "ปวส." : "ปวช.";
        map.set(p.track.code, `${lvl} • ${p.track.majorName}`);
      }
    }
    return Array.from(map.entries()).map(([code, label]) => ({ code, label }));
  }, [projects]);

  // Initialize filters from URL query parameters (Bookmarkable & Preserves Back Navigation)
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const q = params.get("q");
      const adv = params.get("advisor");
      const def = params.get("defense");
      const trk = params.get("track");
      if (q) setSearchTerm(q);
      if (adv) setSelectedAdvisor(adv);
      if (def) setSelectedDefenseStatus(def);
      if (trk) setSelectedTrack(trk);
    }
  }, []);

  // Synchronize state changes to URL query parameters
  const updateUrlParams = (newTerm: string, newAdv: string, newDef: string, newTrack: string) => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams();
    if (newTerm.trim()) params.set("q", newTerm.trim());
    if (newAdv !== "ALL") params.set("advisor", newAdv);
    if (newDef !== "ALL") params.set("defense", newDef);
    if (newTrack !== "ALL") params.set("track", newTrack);
    const queryString = params.toString();
    const newUrl = queryString
      ? `${window.location.pathname}?${queryString}`
      : window.location.pathname;
    window.history.replaceState(null, "", newUrl);
  };

  const handleSearchChange = (val: string) => {
    setSearchTerm(val);
    updateUrlParams(val, selectedAdvisor, selectedDefenseStatus, selectedTrack);
  };

  const handleAdvisorChange = (val: string) => {
    setSelectedAdvisor(val);
    updateUrlParams(searchTerm, val, selectedDefenseStatus, selectedTrack);
  };

  const handleDefenseChange = (val: string) => {
    setSelectedDefenseStatus(val);
    updateUrlParams(searchTerm, selectedAdvisor, val, selectedTrack);
  };

  const handleTrackChange = (val: string) => {
    setSelectedTrack(val);
    updateUrlParams(searchTerm, selectedAdvisor, selectedDefenseStatus, val);
  };

  const handleClearFilters = () => {
    setSearchTerm("");
    setSelectedAdvisor("ALL");
    setSelectedDefenseStatus("ALL");
    setSelectedTrack("ALL");
    updateUrlParams("", "ALL", "ALL", "ALL");
  };

  // Filter projects based on search and filters
  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      // 1. Search term match (Code, Thai title, English title, Member names, Student IDs)
      const term = normalizeSearchText(searchTerm);
      if (term) {
        const matchCode = normalizeSearchText(p.projectCode).includes(term);
        const matchTitleTh = normalizeSearchText(p.titleTh).includes(term);
        const matchTitleEn = normalizeSearchText(p.titleEn).includes(term);
        const matchAdvisor = normalizeSearchText(p.advisor?.name).includes(term);
        const matchMember = p.members?.some(
          (m: any) =>
            normalizeSearchText(m.user?.name).includes(term) ||
            normalizeSearchText(m.user?.studentCode).includes(term) ||
            normalizeSearchText(m.user?.username).includes(term)
        );

        if (!matchCode && !matchTitleTh && !matchTitleEn && !matchAdvisor && !matchMember) {
          return false;
        }
      }

      // 2. Advisor filter (support both p.advisorId and p.advisor?.id)
      const advId = p.advisorId || p.advisor?.id;
      const matchesAdvisor =
        selectedAdvisor === "ALL" || advId === selectedAdvisor;

      // 3. Defense filter
      const matchesDefense =
        selectedDefenseStatus === "ALL" ||
        (selectedDefenseStatus === "PASSED" && p.topicDefense?.status === "PASSED") ||
        (selectedDefenseStatus === "NOT_PASSED" && p.topicDefense?.status !== "PASSED");

      // 4. Track filter
      const matchesTrack =
        selectedTrack === "ALL" || p.track?.code === selectedTrack;

      return matchesAdvisor && matchesDefense && matchesTrack;
    });
  }, [projects, searchTerm, selectedAdvisor, selectedDefenseStatus, selectedTrack]);

  // Summary counts
  const totalCount = projects.length;
  const passedDefenseCount = projects.filter(
    (p) => p.topicDefense?.status === "PASSED"
  ).length;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                userRole === "DEPT_HEAD"
                  ? "bg-violet-600"
                  : isAdvisor
                  ? "bg-purple-600"
                  : "bg-blue-600"
              }`}
            />
            <span
              className={`text-xs font-bold uppercase tracking-wider ${
                userRole === "DEPT_HEAD"
                  ? "text-violet-700"
                  : isAdvisor
                  ? "text-purple-700"
                  : "text-blue-700"
              }`}
            >
              {userRole === "DEPT_HEAD"
                ? "หัวหน้าแผนกวิชา (Department Head)"
                : isAdvisor
                ? "อาจารย์ (งานอาจารย์ที่ปรึกษา)"
                : userRole === "ADMIN"
                ? "ผู้ดูแลระบบ (System Admin)"
                : "อาจารย์ประจำวิชา (Course Instructor)"}
            </span>
          </div>
          <h2 className="text-2xl font-black text-slate-800 tracking-tight mt-0.5">
            {userRole === "DEPT_HEAD"
              ? "คลังโครงงานทั้งแผนกวิชา (ทุกสาขา)"
              : isAdvisor
              ? "โครงงานในความดูแล"
              : userRole === "ADMIN"
              ? "คลังโครงงานทั้งหมดในระบบ"
              : "โครงงานในสาขาที่รับผิดชอบ"}
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {userRole === "DEPT_HEAD"
              ? `ภาพรวมโครงงานนักศึกษาทุกสาขาในแผนกวิชา (${totalCount} กลุ่ม) สามารถกรองตามสาขา อาจารย์ที่ปรึกษา และสถานะการสอบได้`
              : isAdvisor
              ? `รายชื่อกลุ่มโครงงานทั้งหมดที่ท่านรับเป็นที่ปรึกษา (${totalCount} กลุ่ม) สามารถเปิดดูเอกสารและประวัติการส่งงานได้ทุกชิ้น`
              : `คลังข้อมูลโครงงานในความรับผิดชอบ (${totalCount} กลุ่ม) สามารถตรวจสอบความก้าวหน้าและเปิดดูเอกสารของนักศึกษาได้`}
          </p>
        </div>

        {/* Stats Summary Pills */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="px-3.5 py-1.5 rounded-xl bg-white border border-slate-200 shadow-2xs text-right">
            <div className="text-[10px] font-semibold text-slate-400">โครงงานทั้งหมด</div>
            <div className="text-sm font-bold text-slate-800">{totalCount} กลุ่ม</div>
          </div>
          <div className="px-3.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 shadow-2xs text-right">
            <div className="text-[10px] font-semibold text-emerald-600">ผ่านสอบหัวข้อแล้ว</div>
            <div className="text-sm font-bold text-emerald-800">{passedDefenseCount} กลุ่ม</div>
          </div>
        </div>
      </div>

      {/* Search and Filters Bar */}
      <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="ค้นหารหัสกลุ่ม, ชื่อโครงงาน, ชื่อนักศึกษา หรือ รหัสนักศึกษา..."
              className="w-full pl-10 pr-8 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all bg-slate-50/50 focus:bg-white"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => handleSearchChange("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            )}
          </div>

          {/* Advisor Filter (Only for Instructor / Admin) */}
          {isInstructorOrAdmin && advisorsList.length > 0 && (
            <div className="sm:w-56">
              <select
                value={selectedAdvisor}
                onChange={(e) => handleAdvisorChange(e.target.value)}
                className="w-full text-xs py-2 px-3 rounded-xl border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="ALL">อาจารย์ที่ปรึกษาทั้งหมด</option>
                {advisorsList.map((adv) => (
                  <option key={adv.id} value={adv.id}>
                    {adv.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Track / Level Filter */}
          {trackOptions.length > 1 && (
            <div className="sm:w-52">
              <select
                value={selectedTrack}
                onChange={(e) => handleTrackChange(e.target.value)}
                className="w-full text-xs py-2 px-3 rounded-xl border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="ALL">ระดับและสาขาทั้งหมด</option>
                {trackOptions.map((t) => (
                  <option key={t.code} value={t.code}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Defense Status Filter */}
          <div className="sm:w-48">
            <select
              value={selectedDefenseStatus}
              onChange={(e) => handleDefenseChange(e.target.value)}
              className="w-full text-xs py-2 px-3 rounded-xl border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              <option value="ALL">สถานะสอบหัวข้อทั้งหมด</option>
              <option value="PASSED">✓ ผ่านสอบหัวข้อแล้ว</option>
              <option value="NOT_PASSED">รอนำเสนอหัวข้อ</option>
            </select>
          </div>
        </div>

        {/* Filter result hint */}
        {(searchTerm || selectedAdvisor !== "ALL" || selectedDefenseStatus !== "ALL" || selectedTrack !== "ALL") && (
          <div className="text-xs text-slate-500 flex items-center justify-between pt-1">
            <span>
              พบผลลัพธ์ <strong>{filteredProjects.length}</strong> จากทั้งหมด {totalCount} กลุ่ม
            </span>
            <button
              type="button"
              onClick={handleClearFilters}
              className="text-xs text-indigo-600 hover:underline font-semibold"
            >
              ล้างตัวกรองทั้งหมด
            </button>
          </div>
        )}
      </div>

      {/* Projects Cards Grid */}
      {filteredProjects.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-white border border-slate-200 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <FolderOpen className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-700 mb-1">
            {searchTerm || selectedAdvisor !== "ALL" || selectedDefenseStatus !== "ALL" || selectedTrack !== "ALL"
              ? "ไม่พบกลุ่มโครงงานที่ตรงกับเงื่อนไขการค้นหา"
              : "ยังไม่มีกลุ่มโครงงานในระบบ"}
          </h3>
          <p className="text-xs text-slate-400">
            {searchTerm || selectedAdvisor !== "ALL" || selectedDefenseStatus !== "ALL" || selectedTrack !== "ALL"
              ? "ลองเปลี่ยนคำค้นหา หรือกดล้างตัวกรองเพื่อดูรายการทั้งหมด"
              : "เมื่อมีนักศึกษาสร้างกลุ่มและส่งคำขอ รายการโครงงานจะปรากฏที่นี่"}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredProjects.map((p) => {
            const isDefensePassed = p.topicDefense?.status === "PASSED";
            const totalWeeks = p.track?.totalWeeks || 18;
            const levelLabel =
              p.track?.level === "PVS" ? "ปวส." : p.track?.level === "PVC" ? "ปวช." : "";

            // Count completed chapters (status === "APPROVED")
            const approvedChaptersCount =
              typeof p.approvedChaptersCount === "number"
                ? p.approvedChaptersCount
                : (p.submissions || []).filter(
                    (s: any) =>
                      s.status === "APPROVED" &&
                      s.task?.code?.startsWith("CH") &&
                      s.weekNumber === 0
                  ).length;

            // Count submitted weeks for TK2
            const submittedTk2Count =
              typeof p.submittedTk2Count === "number"
                ? p.submittedTk2Count
                : (p.submissions || []).filter(
                    (s: any) => s.weekNumber > 0 && s.status !== "DRAFT"
                  ).length;

            return (
              <div
                key={p.id}
                className="p-5 rounded-2xl border border-slate-200 bg-white hover:border-indigo-300 hover:shadow-md transition-all flex flex-col justify-between group"
              >
                <div>
                  {/* Top Bar: Project Code & Defense Badge */}
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-indigo-700 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 tracking-wide">
                        {p.projectCode}
                      </span>
                      {p.track && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                          {levelLabel} {p.track.majorName}
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 ${isDefensePassed
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-amber-50 text-amber-700 border border-amber-200"
                        }`}
                    >
                      {isDefensePassed ? (
                        <>
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>ผ่านสอบหัวข้อแล้ว</span>
                        </>
                      ) : (
                        <>
                          <Clock className="w-3 h-3 text-amber-600" />
                          <span>รอนำเสนอหัวข้อ</span>
                        </>
                      )}
                    </span>
                  </div>

                  {/* Project Titles */}
                  <h3 className="text-base font-bold text-slate-800 group-hover:text-indigo-600 transition-colors line-clamp-2">
                    {p.titleTh}
                  </h3>
                  {p.titleEn && (
                    <p className="text-xs text-slate-400 italic line-clamp-1 mt-0.5">
                      {p.titleEn}
                    </p>
                  )}

                  {/* Advisor Info (Crucial for Instructor) */}
                  <div className="mt-3.5 p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-slate-500">
                      <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>ครูที่ปรึกษา:</span>
                    </span>
                    <strong className="text-slate-700">
                      {p.advisor?.name || "ยังไม่มีที่ปรึกษา"}
                    </strong>
                  </div>

                  {/* Members list */}
                  <div className="mt-3 text-xs text-slate-500 flex items-start gap-1.5">
                    <Users className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <span className="font-semibold text-slate-600">สมาชิก: </span>
                      {p.members?.map((m: any) => m.user?.name).join(", ") || "ไม่มีสมาชิก"}
                    </div>
                  </div>
                </div>

                {/* Bottom Footer: Stats & Direct Action Link */}
                <div className="mt-5 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-xs">
                    <span className="text-slate-500" title="เล่มรายงานบทที่ 1-5 ที่ผ่านการอนุมัติสมบูรณ์แล้ว">
                      เล่มรายงาน:{" "}
                      <strong
                        className={
                          approvedChaptersCount === 5 ? "text-emerald-600" : "text-slate-700"
                        }
                      >
                        {approvedChaptersCount}/5 บท
                      </strong>
                    </span>
                    <span className="text-slate-300">•</span>
                    <span className="text-slate-500" title="จำนวนสัปดาห์ที่ส่งรายงาน ทค.2">
                      ทค.2: <strong className="text-slate-700">{submittedTk2Count}/{totalWeeks} วีค</strong>
                    </span>
                  </div>

                  <Link
                    href={`/projects/${p.id}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 transition shadow-2xs group-hover:shadow-xs"
                  >
                    <span>เปิดดูคลังงานกลุ่มนี้</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

