"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/actions/authActions";
import {
  ChevronDown,
  ChevronRight,
  BookOpen,
  FileSpreadsheet,
  Layers,
  Users,
  CalendarCheck,
  ClipboardList,
  SlidersHorizontal,
  Home,
  Lock,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileText,
  UserCheck,
  Megaphone,
  Sparkles,
  ShieldAlert,
  GraduationCap,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  FolderOpen,
} from "lucide-react";
import { TaskStatusInfo } from "@/lib/workflow";

interface SidebarProps {
  currentUser?: any;
  userRole: string;
  group: any;
  taskCategories: any[];
  taskStatuses: Record<string, TaskStatusInfo>;
  reviewCounts?: {
    tier1Pending: number;
    tier2Pending: number;
  };
}

export function Sidebar({
  currentUser,
  userRole,
  group,
  taskCategories,
  taskStatuses,
  reviewCounts = { tier1Pending: 0, tier2Pending: 0 },
}: SidebarProps) {
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const [isCollapsed, setIsCollapsed] = useState(false);

  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    CHAPTERS: true,
    TK_FORMS: true,
    APPENDIX: false,
    ADMIN: true,
    INSTRUCTOR: true,
    ADVISOR: true,
    STUDENT: true,
  });

  const toggleSection = (code: string) => {
    setOpenSections((prev) => ({ ...prev, [code]: !prev[code] }));
  };

  const handleLogout = () => {
    startTransition(async () => {
      await logoutAction();
    });
  };

  const getRoleBadge = (role: string) => {
    switch (role) {
      case "STUDENT":
        return (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-blue-100 text-blue-800">
            นักศึกษา
          </span>
        );
      case "ADVISOR":
        return (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-purple-100 text-purple-800">
            อาจารย์ผู้เชี่ยวชาญ
          </span>
        );
      case "INSTRUCTOR":
        return (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-100 text-emerald-800">
            อาจารย์ประจำวิชา
          </span>
        );
      case "ADMIN":
        return (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-rose-100 text-rose-800">
            ผู้ดูแลระบบ
          </span>
        );
      default:
        return null;
    }
  };

  const getAvatarInfo = (role: string, name: string) => {
    switch (role) {
      case "STUDENT":
        return {
          bg: "bg-blue-100 text-blue-700 ring-2 ring-blue-200",
          letter: name ? name.charAt(0) : "ศ",
        };
      case "ADVISOR":
        return {
          bg: "bg-purple-100 text-purple-700 ring-2 ring-purple-200",
          letter: "อ",
        };
      case "INSTRUCTOR":
        return {
          bg: "bg-emerald-100 text-emerald-700 ring-2 ring-emerald-200",
          letter: "ว",
        };
      case "ADMIN":
        return {
          bg: "bg-rose-100 text-rose-700 ring-2 ring-rose-200",
          letter: "A",
        };
      default:
        return {
          bg: "bg-slate-100 text-slate-700",
          letter: "U",
        };
    }
  };

  const renderStatusDot = (taskCode: string) => {
    const info = taskStatuses[taskCode];
    if (!info) return <span className="w-2 h-2 rounded-full bg-slate-300" />;

    if (!info.isUnlocked) {
      return <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
    }

    switch (info.status) {
      case "APPROVED":
        return (
          <span
            className="w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-emerald-100 shrink-0"
            title="ผ่านสมบูรณ์"
          />
        );
      case "SUBMITTED_TIER1":
      case "SUBMITTED_TIER2":
        return (
          <span
            className="w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-amber-100 shrink-0"
            title="รอตรวจ"
          />
        );
      case "CHANGES_REQUESTED_TIER1":
      case "CHANGES_REQUESTED_TIER2":
        return (
          <span
            className="w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-rose-100 shrink-0"
            title="สั่งแก้ไข"
          />
        );
      default:
        return (
          <span className="w-2.5 h-2.5 rounded-full bg-slate-300 shrink-0" title="แบบร่าง" />
        );
    }
  };

  const chaptersCategory = taskCategories.find((c) => c.code === "CHAPTERS");
  const tkCategory = taskCategories.find((c) => c.code === "TK_FORMS");
  const appendixCategory = taskCategories.find((c) => c.code === "APPENDIX");

  const avatarInfo = getAvatarInfo(currentUser?.role, currentUser?.name);

  return (
    <aside
      className={`${
        isCollapsed ? "w-20" : "w-72"
      } bg-white border-r border-slate-200 flex flex-col shrink-0 select-none h-full transition-all duration-300 ease-in-out`}
    >
      {/* Sidebar Header: Toggle Expand/Collapse */}
      <div
        className={`px-3 py-3 border-b border-slate-100 flex items-center shrink-0 ${
          isCollapsed ? "justify-center" : "justify-between"
        }`}
      >
        {!isCollapsed && (
          <div className="flex items-center gap-2 text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span className="w-2 h-2 rounded-full bg-indigo-600" />
            <span>เมนูระบบ</span>
          </div>
        )}
        <button
          type="button"
          onClick={() => setIsCollapsed(!isCollapsed)}
          title={isCollapsed ? "ขยายแถบเมนู (Expand)" : "ย่อแถบเมนู (Collapse)"}
          className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition"
        >
          {isCollapsed ? (
            <PanelLeftOpen className="w-4 h-4" />
          ) : (
            <PanelLeftClose className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Main Navigation Links (Scrollable independently like Gemini) */}
      <div className="p-3 space-y-4 flex-1 min-h-0 overflow-y-auto">
        {/* Main Dashboard Link */}
        <div>
          <Link
            href="/dashboard"
            title="แดชบอร์ดหน้าหลัก"
            className={`flex items-center ${
              isCollapsed ? "justify-center px-2 py-2.5" : "gap-3 px-3 py-2.5"
            } rounded-xl text-sm font-semibold transition-colors ${
              pathname === "/dashboard"
                ? "bg-indigo-50 text-indigo-700 font-bold"
                : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            <Home className="w-4 h-4 text-indigo-600 shrink-0" />
            {!isCollapsed && (
              <span className="truncate">
                {userRole === "STUDENT"
                  ? "แดชบอร์ดโครงงานของฉัน"
                  : userRole === "ADVISOR"
                  ? "แดชบอร์ดที่ปรึกษา"
                  : userRole === "INSTRUCTOR"
                  ? "แดชบอร์ดรายวิชา"
                  : "ภาพรวมระบบ"}
              </span>
            )}
          </Link>
        </div>

        {/* =========================================================================
            ROLE 1: ADMIN (ผู้ดูแลระบบ)
           ========================================================================= */}
        {userRole === "ADMIN" && (
          <div className="space-y-1">
            {!isCollapsed && (
              <div className="px-2 py-1 text-xs font-bold text-rose-700 uppercase tracking-wider flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>การจัดการผู้ใช้ (Admin Only)</span>
              </div>
            )}

            <Link
              href="/admin/students"
              title="จัดการรายชื่อนักศึกษา"
              className={`flex items-center ${
                isCollapsed ? "justify-center px-2 py-2" : "gap-2.5 px-3 py-2"
              } rounded-xl text-xs font-bold transition-colors ${
                pathname === "/admin/students"
                  ? "bg-rose-50 text-rose-800"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Users className="w-4 h-4 text-rose-600 shrink-0" />
              {!isCollapsed && <span>จัดการรายชื่อนักศึกษา</span>}
            </Link>

            <Link
              href="/admin/teachers"
              title="จัดการรายชื่ออาจารย์"
              className={`flex items-center ${
                isCollapsed ? "justify-center px-2 py-2" : "gap-2.5 px-3 py-2"
              } rounded-xl text-xs font-bold transition-colors ${
                pathname === "/admin/teachers"
                  ? "bg-rose-50 text-rose-800"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <GraduationCap className="w-4 h-4 text-rose-600 shrink-0" />
              {!isCollapsed && <span>จัดการรายชื่ออาจารย์</span>}
            </Link>

            <Link
              href="/projects"
              title="โครงงานทั้งหมด"
              className={`flex items-center ${
                isCollapsed ? "justify-center px-2 py-2" : "gap-2.5 px-3 py-2"
              } rounded-xl text-xs font-bold transition-colors ${
                pathname.startsWith("/projects")
                  ? "bg-rose-50 text-rose-800"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <FolderOpen className="w-4 h-4 text-rose-600 shrink-0" />
              {!isCollapsed && <span>โครงงานทั้งหมด</span>}
            </Link>
          </div>
        )}

        {/* =========================================================================
            ROLE 2: INSTRUCTOR (อาจารย์ประจำวิชา)
           ========================================================================= */}
        {userRole === "INSTRUCTOR" && (
          <div className="space-y-1">
            {!isCollapsed && (
              <div className="px-2 py-1 text-xs font-bold text-blue-700 uppercase tracking-wider flex items-center gap-1.5">
                <ClipboardList className="w-3.5 h-3.5" />
                <span>เมนูอาจารย์ประจำวิชา</span>
              </div>
            )}

            <Link
              href="/review/tier2"
              title="คิวตรวจด่าน 2 (ด่านสุดท้าย)"
              className={`flex items-center ${
                isCollapsed ? "justify-center px-2 py-2 relative" : "justify-between px-3 py-2"
              } rounded-xl text-xs font-bold transition-colors ${
                pathname === "/review/tier2"
                  ? "bg-blue-50 text-blue-700"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <div className={`flex items-center ${isCollapsed ? "" : "gap-2"}`}>
                <ClipboardList className="w-4 h-4 text-blue-600 shrink-0" />
                {!isCollapsed && <span>คิวตรวจด่าน 2 (ด่านสุดท้าย)</span>}
              </div>
              {reviewCounts.tier2Pending > 0 && (
                <span
                  className={`${
                    isCollapsed
                      ? "absolute top-1 right-1 w-2 h-2 rounded-full bg-blue-600"
                      : "px-2 py-0.5 text-[10px] font-bold rounded-full bg-blue-600 text-white"
                  }`}
                >
                  {!isCollapsed && reviewCounts.tier2Pending}
                </span>
              )}
            </Link>

            <Link
              href="/projects"
              title="โครงงานทั้งหมด"
              className={`flex items-center ${
                isCollapsed ? "justify-center px-2 py-2" : "gap-2 px-3 py-2"
              } rounded-xl text-xs font-medium transition-colors ${
                pathname.startsWith("/projects")
                  ? "bg-blue-50 text-blue-700 font-bold"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <FolderOpen className="w-4 h-4 text-blue-600 shrink-0" />
              {!isCollapsed && <span>โครงงานทั้งหมด</span>}
            </Link>

            <Link
              href="/defense"
              title="ลงผลสอบหัวข้อ / จัดตารางสอบกลุ่ม"
              className={`flex items-center ${
                isCollapsed ? "justify-center px-2 py-2" : "gap-2 px-3 py-2"
              } rounded-xl text-xs font-medium transition-colors ${
                pathname === "/defense"
                  ? "bg-blue-50 text-blue-700 font-bold"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <CalendarCheck className="w-4 h-4 text-blue-600 shrink-0" />
              {!isCollapsed && <span>จัดวันสอบหัวข้อ (กลุ่ม)</span>}
            </Link>

            <Link
              href="/exam-schedule"
              title="ตารางสอบภาพรวมของวิชา"
              className={`flex items-center ${
                isCollapsed ? "justify-center px-2 py-2" : "gap-2 px-3 py-2"
              } rounded-xl text-xs font-medium transition-colors ${
                pathname === "/exam-schedule"
                  ? "bg-blue-50 text-blue-700 font-bold"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <CalendarCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              {!isCollapsed && <span>นัดหมายสอบภาพรวม</span>}
            </Link>

            <Link
              href="/announcements"
              title="กระดานประกาศข่าวสารรายวิชา"
              className={`flex items-center ${
                isCollapsed ? "justify-center px-2 py-2" : "gap-2 px-3 py-2"
              } rounded-xl text-xs font-medium transition-colors ${
                pathname === "/announcements"
                  ? "bg-blue-50 text-blue-700 font-bold"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Megaphone className="w-4 h-4 text-amber-600 shrink-0" />
              {!isCollapsed && <span>กระดานประกาศรายวิชา</span>}
            </Link>

            <Link
              href="/instructor/schedule"
              title="ตั้งค่ารอบ ทค.2 (18 สัปดาห์)"
              className={`flex items-center ${
                isCollapsed ? "justify-center px-2 py-2" : "gap-2 px-3 py-2"
              } rounded-xl text-xs font-medium transition-colors ${
                pathname === "/instructor/schedule"
                  ? "bg-blue-50 text-blue-700 font-bold"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <SlidersHorizontal className="w-4 h-4 text-slate-600 shrink-0" />
              {!isCollapsed && <span>ตั้งค่ารอบ ทค.2 (18 สัปดาห์)</span>}
            </Link>
          </div>
        )}

        {/* =========================================================================
            ROLE 3: ADVISOR (อาจารย์ผู้เชี่ยวชาญ)
           ========================================================================= */}
        {userRole === "ADVISOR" && (
          <div className="space-y-1">
            {!isCollapsed && (
              <div className="px-2 py-1 text-xs font-bold text-purple-700 uppercase tracking-wider flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5" />
                <span>เมนูอาจารย์ผู้เชี่ยวชาญ</span>
              </div>
            )}

            <Link
              href="/review/tier1"
              title="คิวตรวจด่าน 1 (ที่ปรึกษา)"
              className={`flex items-center ${
                isCollapsed ? "justify-center px-2 py-2 relative" : "justify-between px-3 py-2"
              } rounded-xl text-xs font-bold transition-colors ${
                pathname === "/review/tier1"
                  ? "bg-purple-50 text-purple-700"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <div className={`flex items-center ${isCollapsed ? "" : "gap-2"}`}>
                <ClipboardList className="w-4 h-4 text-purple-600 shrink-0" />
                {!isCollapsed && <span>คิวตรวจด่าน 1 (ที่ปรึกษา)</span>}
              </div>
              {reviewCounts.tier1Pending > 0 && (
                <span
                  className={`${
                    isCollapsed
                      ? "absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-500"
                      : "px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-500 text-white"
                  }`}
                >
                  {!isCollapsed && reviewCounts.tier1Pending}
                </span>
              )}
            </Link>

            <Link
              href="/projects"
              title="โครงงานในความดูแล"
              className={`flex items-center ${
                isCollapsed ? "justify-center px-2 py-2" : "gap-2 px-3 py-2"
              } rounded-xl text-xs font-medium transition-colors ${
                pathname.startsWith("/projects")
                  ? "bg-purple-50 text-purple-700 font-bold"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <FolderOpen className="w-4 h-4 text-purple-600 shrink-0" />
              {!isCollapsed && <span>โครงงานในความดูแล</span>}
            </Link>

            <Link
              href="/advisor/requests"
              title="คำขอเป็นที่ปรึกษา & กลุ่มที่ดูแล"
              className={`flex items-center ${
                isCollapsed ? "justify-center px-2 py-2" : "gap-2 px-3 py-2"
              } rounded-xl text-xs font-medium transition-colors ${
                pathname === "/advisor/requests"
                  ? "bg-purple-50 text-purple-700 font-bold"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Users className="w-4 h-4 text-purple-600 shrink-0" />
              {!isCollapsed && <span>คำขอเป็นที่ปรึกษา & กลุ่มที่ดูแล</span>}
            </Link>

            <Link
              href="/advisor/profile"
              title="โปรไฟล์ผู้เชี่ยวชาญ (ของฉัน)"
              className={`flex items-center ${
                isCollapsed ? "justify-center px-2 py-2" : "gap-2 px-3 py-2"
              } rounded-xl text-xs font-medium transition-colors ${
                pathname === "/advisor/profile"
                  ? "bg-purple-50 text-purple-700 font-bold"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Sparkles className="w-4 h-4 text-purple-600 shrink-0" />
              {!isCollapsed && <span>โปรไฟล์ผู้เชี่ยวชาญ (ของฉัน)</span>}
            </Link>

            <Link
              href="/announcements"
              title="ประกาศจากอาจารย์ประจำวิชา"
              className={`flex items-center ${
                isCollapsed ? "justify-center px-2 py-2" : "gap-2 px-3 py-2"
              } rounded-xl text-xs font-medium transition-colors ${
                pathname === "/announcements"
                  ? "bg-purple-50 text-purple-700 font-bold"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Megaphone className="w-4 h-4 text-amber-600 shrink-0" />
              {!isCollapsed && <span>ประกาศจากอาจารย์ประจำวิชา</span>}
            </Link>
          </div>
        )}

        {/* =========================================================================
            ROLE 4: STUDENT (นักศึกษา)
           ========================================================================= */}
        {userRole === "STUDENT" && (
          <>
            {/* Step 1 & Gate 1 */}
            <div className="space-y-1">
              {!isCollapsed && (
                <div className="px-2 py-1 text-xs font-bold text-slate-500 uppercase tracking-wider">
                  1. ก่อตั้งโครงงาน & สอบหัวข้อ
                </div>
              )}

              <Link
                href="/group"
                title="กลุ่ม & ขอที่ปรึกษา"
                className={`flex items-center ${
                  isCollapsed ? "justify-center px-2 py-2" : "justify-between px-3 py-2"
                } rounded-xl text-xs font-medium transition-colors ${
                  pathname === "/group"
                    ? "bg-indigo-50 text-indigo-700 font-bold"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <div className={`flex items-center ${isCollapsed ? "" : "gap-2"}`}>
                  <Users className="w-4 h-4 text-indigo-600 shrink-0" />
                  {!isCollapsed && <span>กลุ่ม & ขอที่ปรึกษา</span>}
                </div>
                {!isCollapsed &&
                  (group?.isLocked ? (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                      ล็อกแล้ว
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                      กำลังจัดตั้ง
                    </span>
                  ))}
              </Link>

              <Link
                href="/defense"
                title="สอบนำเสนอหัวข้อ (Gate)"
                className={`flex items-center ${
                  isCollapsed ? "justify-center px-2 py-2" : "justify-between px-3 py-2"
                } rounded-xl text-xs font-medium transition-colors ${
                  pathname === "/defense"
                    ? "bg-indigo-50 text-indigo-700 font-bold"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <div className={`flex items-center ${isCollapsed ? "" : "gap-2"}`}>
                  <CalendarCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                  {!isCollapsed && <span>สอบนำเสนอหัวข้อ (Gate)</span>}
                </div>
                {!isCollapsed &&
                  (group?.topicDefense?.status === "PASSED" ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                  ))}
              </Link>
            </div>

            {/* Step 2: บทที่ 1-5 */}
            <div className="space-y-1 border-t border-slate-100 pt-3">
              {!isCollapsed ? (
                <>
                  <button
                    onClick={() => toggleSection("CHAPTERS")}
                    className="w-full flex items-center justify-between text-xs font-bold text-slate-700 uppercase tracking-wider px-2 py-1.5 hover:text-indigo-600"
                  >
                    <div className="flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span>2. หมวดบทที่ 1–5</span>
                    </div>
                    {openSections["CHAPTERS"] ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                  </button>

                  {openSections["CHAPTERS"] && (
                    <div className="mt-1 space-y-1 pl-2">
                      {chaptersCategory?.tasks?.map((task: any) => {
                        const isActive = pathname === `/chapters/${task.code}`;
                        const info = taskStatuses[task.code];
                        return (
                          <Link
                            key={task.id}
                            href={`/chapters/${task.code}`}
                            title={task.title}
                            className={`flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                              isActive
                                ? "bg-indigo-50 text-indigo-700 font-bold"
                                : "text-slate-700 hover:bg-slate-100"
                            } ${!info?.isUnlocked ? "opacity-75" : ""}`}
                          >
                            <div className="flex items-center gap-2 truncate pr-2">
                              {renderStatusDot(task.code)}
                              <span className="truncate">{task.title.split(":")[0]}</span>
                            </div>
                            {info?.isUnlocked && info.status === "APPROVED" && (
                              <span className="text-[10px] text-emerald-700 font-bold">ผ่าน</span>
                            )}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : (
                <Link
                  href="/chapters/CH1"
                  title="หมวดรายงานบทที่ 1–5"
                  className={`flex items-center justify-center px-2 py-2 rounded-xl text-xs transition-colors ${
                    pathname.startsWith("/chapters")
                      ? "bg-indigo-50 text-indigo-700 font-bold"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <BookOpen className="w-4 h-4 text-indigo-600 shrink-0" />
                </Link>
              )}
            </div>

            {/* Step 3: แบบฟอร์ม ทค. */}
            <div className="space-y-1 border-t border-slate-100 pt-3">
              {!isCollapsed ? (
                <>
                  <button
                    onClick={() => toggleSection("TK_FORMS")}
                    className="w-full flex items-center justify-between text-xs font-bold text-slate-700 uppercase tracking-wider px-2 py-1.5 hover:text-indigo-600"
                  >
                    <div className="flex items-center gap-2">
                      <FileSpreadsheet className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span>3. หมวดแบบฟอร์ม ทค.</span>
                    </div>
                    {openSections["TK_FORMS"] ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                  </button>

                  {openSections["TK_FORMS"] && (
                    <div className="mt-1 space-y-1 pl-2">
                      <Link
                        href="/tk2"
                        className={`flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                          pathname === "/tk2"
                            ? "bg-indigo-50 text-indigo-700 font-bold"
                            : "text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-blue-500" />
                          <span>ทค.2 (รายงาน 18 สัปดาห์)</span>
                        </div>
                      </Link>

                      <Link
                        href="/tk-forms"
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                          pathname === "/tk-forms"
                            ? "bg-indigo-50 text-indigo-700 font-bold"
                            : "text-slate-500 hover:bg-slate-100"
                        }`}
                      >
                        <FileText className="w-3.5 h-3.5 text-slate-400" />
                        <span>แบบฟอร์ม ทค.1, 3, 4, 5 (ภายนอก)</span>
                      </Link>
                    </div>
                  )}
                </>
              ) : (
                <Link
                  href="/tk2"
                  title="ทค.2 (รายงาน 18 สัปดาห์)"
                  className={`flex items-center justify-center px-2 py-2 rounded-xl text-xs transition-colors ${
                    pathname === "/tk2"
                      ? "bg-indigo-50 text-indigo-700 font-bold"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <FileSpreadsheet className="w-4 h-4 text-indigo-600 shrink-0" />
                </Link>
              )}
            </div>

            {/* Step 4: ส่วนประกอบเล่มและภาคผนวก */}
            <div className="space-y-1 border-t border-slate-100 pt-3">
              {!isCollapsed ? (
                <>
                  <button
                    onClick={() => toggleSection("APPENDIX")}
                    className="w-full flex items-center justify-between text-xs font-bold text-slate-700 uppercase tracking-wider px-2 py-1.5 hover:text-indigo-600"
                  >
                    <div className="flex items-center gap-2">
                      <Layers className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span>4. ส่วนประกอบเล่ม & ภาคผนวก</span>
                    </div>
                    {openSections["APPENDIX"] ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                  </button>

                  {openSections["APPENDIX"] && (
                    <div className="mt-1 space-y-1 pl-2">
                      {appendixCategory?.tasks?.map((task: any) => {
                        const isActive = pathname === `/appendix/${task.code}`;
                        const info = taskStatuses[task.code];
                        return (
                          <Link
                            key={task.id}
                            href={`/appendix/${task.code}`}
                            title={task.title}
                            className={`flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                              isActive
                                ? "bg-indigo-50 text-indigo-700 font-bold"
                                : "text-slate-700 hover:bg-slate-100"
                            } ${!info?.isUnlocked ? "opacity-75" : ""}`}
                          >
                            <div className="flex items-center gap-2 truncate pr-2">
                              {renderStatusDot(task.code)}
                              <span className="truncate">{task.title.split("(")[0]}</span>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : (
                <Link
                  href="/appendix/AP1"
                  title="ส่วนประกอบเล่ม & ภาคผนวก"
                  className={`flex items-center justify-center px-2 py-2 rounded-xl text-xs transition-colors ${
                    pathname.startsWith("/appendix")
                      ? "bg-indigo-50 text-indigo-700 font-bold"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Layers className="w-4 h-4 text-indigo-600 shrink-0" />
                </Link>
              )}
            </div>

            {/* Announcements & Exam Schedule (Read-only for Students) */}
            <div className="space-y-1 border-t border-slate-100 pt-3">
              {!isCollapsed && (
                <div className="px-2 py-1 text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                  <Megaphone className="w-3 h-3 text-slate-400" />
                  <span>กระดานข้อมูล & กำหนดการวิชา</span>
                </div>
              )}

              <Link
                href="/announcements"
                title="ประกาศข่าวสารรายวิชา"
                className={`flex items-center ${
                  isCollapsed ? "justify-center px-2 py-2" : "gap-2.5 px-3 py-2"
                } rounded-xl text-xs font-medium transition-colors ${
                  pathname === "/announcements"
                    ? "bg-indigo-50 text-indigo-700 font-bold"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <Megaphone className="w-4 h-4 text-amber-600 shrink-0" />
                {!isCollapsed && <span>ประกาศข่าวสารรายวิชา</span>}
              </Link>

              <Link
                href="/exam-schedule"
                title="กำหนดการสอบภาพรวม"
                className={`flex items-center ${
                  isCollapsed ? "justify-center px-2 py-2" : "gap-2.5 px-3 py-2"
                } rounded-xl text-xs font-medium transition-colors ${
                  pathname === "/exam-schedule"
                    ? "bg-indigo-50 text-indigo-700 font-bold"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <CalendarCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                {!isCollapsed && <span>กำหนดการสอบภาพรวม</span>}
              </Link>
            </div>
          </>
        )}
      </div>

      {/* Footer info: Project info for student */}
      {userRole === "STUDENT" && group && !isCollapsed && (
        <div className="p-3 border-t border-slate-100 bg-slate-50/80 shrink-0">
          <div className="text-xs">
            <span className="font-semibold text-slate-500 text-[11px] block">
              โครงงานของคุณ:
            </span>
            <p className="font-bold text-indigo-950 truncate mt-0.5">{group.titleTh}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              ที่ปรึกษา: {group.advisor?.name || "ยังไม่มีที่ปรึกษา"}
            </p>
          </div>
        </div>
      )}

      {/* Admin note */}
      {userRole === "ADMIN" && !isCollapsed && (
        <div className="p-3 border-t border-slate-100 bg-rose-50 text-rose-900 text-[11px] shrink-0">
          <strong>โหมดผู้ดูแลระบบ:</strong> จัดการรายชื่อผู้ใช้เท่านั้น
        </div>
      )}

      {/* User Profile Card (Sidebar Footer - Fixed at bottom like Gemini) */}
      {currentUser && (
        <div className="p-3 border-t border-slate-200 bg-white shrink-0 mt-auto">
          {!isCollapsed ? (
            <div className="flex items-center justify-between gap-2.5 p-1 rounded-xl hover:bg-slate-50 transition">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${avatarInfo.bg}`}
                >
                  {avatarInfo.letter}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-800 truncate leading-tight">
                    {currentUser.name}
                  </p>
                  <div className="flex items-center gap-1.5 mt-1">
                    {getRoleBadge(currentUser.role)}
                  </div>
                  <p className="text-[10px] text-slate-400 truncate mt-0.5">
                    {currentUser.studentCode
                      ? `รหัส: ${currentUser.studentCode}`
                      : currentUser.department || currentUser.email}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                disabled={isPending}
                title="ออกจากระบบ"
                className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <div
                title={`${currentUser.name} (${currentUser.role})`}
                className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 cursor-default ${avatarInfo.bg}`}
              >
                {avatarInfo.letter}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                disabled={isPending}
                title="ออกจากระบบ"
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
