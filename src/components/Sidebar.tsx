"use client";

import { useEffect, useState, useTransition } from "react";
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
  ClipboardCheck,
  SlidersHorizontal,
  Home,
  Lock,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileText,
  Megaphone,
  ShieldCheck,
  GraduationCap,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  FolderOpen,
  Settings,
  X,
} from "lucide-react";
import { TaskStatusInfo } from "@/lib/workflow";

const LINK_PREFETCH = process.env.NODE_ENV === "production" ? undefined : false;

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
  badgeCounts?: {
    tier1Pending?: number;
    tier2Pending?: number;
    advisorRequestsPending?: number;
    expertInvitesPending?: number;
    instructorDefensePending?: number;
    deptHeadPending?: number;
    assignmentsPending?: number;
  };
  mobileOpen?: boolean;
  mobileDrawerVisible?: boolean;
  isDraggingMobile?: boolean;
  onCloseMobile?: () => void;
  onNavigateMobile?: (href?: string) => void;
}

export function Sidebar({
  currentUser,
  userRole,
  group,
  taskCategories,
  taskStatuses,
  reviewCounts = { tier1Pending: 0, tier2Pending: 0 },
  badgeCounts,
  mobileOpen = false,
  mobileDrawerVisible = false,
  isDraggingMobile = false,
  onCloseMobile,
  onNavigateMobile,
}: SidebarProps) {
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [railTooltip, setRailTooltip] = useState<{
    label: string;
    top: number;
    left: number;
  } | null>(null);

  const isDefensePassed = group?.topicDefense?.status === "PASSED";

  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    CHAPTERS: pathname.startsWith("/chapters"),
    APPENDIX: pathname.startsWith("/appendix"),
    LOCKED_PREVIEW: false,
  });

  useEffect(() => {
    setOpenSections((prev) => ({
      ...prev,
      CHAPTERS: pathname.startsWith("/chapters") ? true : prev.CHAPTERS,
      APPENDIX: pathname.startsWith("/appendix") ? true : prev.APPENDIX,
    }));
  }, [pathname]);

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseMobile?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  useEffect(() => {
    setRailTooltip(null);
  }, [isCollapsed, pathname]);

  const showRailTooltip = (e: React.SyntheticEvent<HTMLElement>, label: string) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setRailTooltip({
      label,
      top: rect.top + rect.height / 2,
      left: rect.right + 10,
    });
  };

  const hideRailTooltip = () => setRailTooltip(null);

  const getTooltipHandlers = (label: string, enabled: boolean) =>
    enabled
      ? {
        onMouseEnter: (e: React.MouseEvent<HTMLElement>) => showRailTooltip(e, label),
        onMouseLeave: hideRailTooltip,
        onFocus: (e: React.FocusEvent<HTMLElement>) => showRailTooltip(e, label),
        onBlur: hideRailTooltip,
      }
      : {};

  const handleMobileNavigate = (href?: string) => {
    if (onNavigateMobile) onNavigateMobile(href);
    else onCloseMobile?.();
  };

  const toggleSection = (code: string) => {
    setOpenSections((prev) => ({ ...prev, [code]: !prev[code] }));
  };

  const handleLogout = () => {
    startTransition(async () => {
      await logoutAction();
    });
  };

  const getRoleLabel = (role: string) => {
    switch (role) {
      case "STUDENT":
        return "นักศึกษา";
      case "ADVISOR":
        return "อาจารย์";
      case "INSTRUCTOR":
        return "อาจารย์ประจำวิชา";
      case "ADMIN":
        return "ผู้ดูแลระบบ";
      default:
        return role;
    }
  };

  const getAvatarLetter = (role: string, name?: string) => {
    if (role === "STUDENT") return name ? name.charAt(0) : "ศ";
    if (role === "ADVISOR") return "อ";
    if (role === "INSTRUCTOR") return "ว";
    if (role === "ADMIN") return "A";
    return "U";
  };

  const renderStatusDot = (colorClass: string, title: string) => (
    <span
      title={title}
      className={`w-2 h-2 rounded-full shrink-0 ${colorClass}`}
      aria-label={title}
    />
  );

  const renderStatusIndicator = (taskCode: string) => {
    const info = taskStatuses[taskCode];
    if (!info) return <span className="w-1.5 h-1.5 rounded-full bg-status-neutral-dot shrink-0" />;

    if (!info.isUnlocked) {
      return (
        <span title="ยังไม่ปลดล็อก" className="flex items-center">
          <Lock className="w-3.5 h-3.5 text-ink-muted shrink-0" strokeWidth={1.75} />
        </span>
      );
    }

    switch (info.status) {
      case "APPROVED":
        return (
          <span title="ผ่านการอนุมัติสมบูรณ์" className="flex items-center">
            <CheckCircle2 className="w-3.5 h-3.5 text-status-success-fg shrink-0" strokeWidth={2} />
          </span>
        );
      case "SUBMITTED_TIER1":
        return (
          <span title="รออาจารย์ที่ปรึกษาพิจารณา" className="flex items-center">
            <Clock className="w-3.5 h-3.5 text-status-warning-fg shrink-0" strokeWidth={1.75} />
          </span>
        );
      case "SUBMITTED_TIER2":
        return (
          <span title="รออาจารย์ประจำวิชาอนุมัติ" className="flex items-center">
            <Clock className="w-3.5 h-3.5 text-status-info-fg shrink-0" strokeWidth={1.75} />
          </span>
        );
      case "CHANGES_REQUESTED_TIER1":
      case "CHANGES_REQUESTED_TIER2":
        return (
          <span title="มีข้อเสนอแนะให้ปรับปรุงแก้ไข" className="flex items-center">
            <AlertCircle className="w-3.5 h-3.5 text-status-danger-fg shrink-0" strokeWidth={1.75} />
          </span>
        );
      default:
        return (
          <span
            className="w-1.5 h-1.5 rounded-full bg-status-neutral-dot shrink-0"
            title="แบบร่าง (ยังไม่ส่ง)"
          />
        );
    }
  };

  const chaptersCategory = taskCategories.find((c) => c.code === "CHAPTERS");
  const appendixCategory = taskCategories.find((c) => c.code === "APPENDIX");

  const renderNavLink = (
    href: string,
    label: string,
    Icon: any,
    badge?: React.ReactNode,
    exactMatch = false,
    isMobile = false
  ) => {
    const isActive = exactMatch
      ? pathname === href
      : pathname === href || pathname.startsWith(href + "/");

    const compactRail = !isMobile && isCollapsed;

    return (
      <Link
        href={href}
        prefetch={LINK_PREFETCH}
        aria-label={label}
        {...getTooltipHandlers(label, compactRail)}
        onClick={() => {
          hideRailTooltip();
          if (isMobile) handleMobileNavigate(href);
        }}
        className={`group flex items-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${compactRail
          ? "relative justify-center w-11 h-11 mx-auto rounded-full"
          : `justify-between px-3.5 ${isMobile ? "min-h-[44px]" : "min-h-[40px]"} rounded-full`
          } text-[13px] ${isActive
            ? "bg-surface text-ink font-semibold shadow-sm ring-1 ring-hairline"
            : "text-ink-secondary font-medium hover:text-ink hover:bg-surface-tonal"
          }`}
      >
        <div className={`flex items-center min-w-0 ${compactRail ? "" : "gap-3"}`}>
          <Icon
            strokeWidth={1.75}
            className={`w-[18px] h-[18px] shrink-0 transition-colors ${isActive ? "text-primary" : "text-ink-muted group-hover:text-ink"
              }`}
          />
          {!compactRail && <span className="truncate">{label}</span>}
        </div>
        {!compactRail && badge && <div className="shrink-0 ml-2 flex items-center">{badge}</div>}
        {compactRail && badge && (
          <div className="absolute -top-0.5 -right-0.5 scale-75 origin-top-right pointer-events-none flex items-center">
            {badge}
          </div>
        )}
      </Link>
    );
  };

  const renderNumericBadge = (count: number, colorClass = "bg-amber-500") =>
    count > 0 ? (
      <span
        className={`min-w-[20px] h-5 px-1.5 rounded-full ${colorClass} text-white text-[11px] font-semibold inline-flex items-center justify-center`}
      >
        {count}
      </span>
    ) : null;

  const renderDefenseDot = () => {
    const def = group?.topicDefense;
    if (def?.status === "PASSED") {
      return renderStatusDot("bg-emerald-500", "ผ่านการสอบหัวข้อแล้ว");
    }
    if (
      def?.status === "REVISION_REQUIRED" ||
      def?.status === "MISSED" ||
      def?.tk1Status === "CHANGES_REQUESTED_INSTRUCTOR" ||
      def?.tk1Status === "CHANGES_REQUESTED_DEPT_HEAD"
    ) {
      return renderStatusDot("bg-rose-500", "ต้องแก้ไขหรือนัดสอบใหม่");
    }
    if (def?.status === "IN_PROGRESS") {
      return renderStatusDot("bg-emerald-500", "กำลังดำเนินการสอบหัวข้อ");
    }
    if (
      def?.status === "CONDITIONAL_PASSED" ||
      def?.status === "INSTRUCTOR_REQUESTED" ||
      def?.tk1Status === "PENDING_INSTRUCTOR" ||
      def?.tk1Status === "INSTRUCTOR_APPROVED" ||
      def?.tk1Status === "PENDING_DEPT_HEAD"
    ) {
      return renderStatusDot("bg-amber-500", "อยู่ระหว่างดำเนินการ");
    }
    if (def?.status === "SCHEDULED" || def?.tk1Status === "APPROVED") {
      return renderStatusDot("bg-blue-500", "พร้อมสอบ / มีตารางสอบแล้ว");
    }
    if (!group?.isLocked) {
      return <Lock className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.75} />;
    }
    return renderStatusDot("bg-status-neutral-dot", "พร้อมยื่นแบบ ทค.1");
  };

  const renderSidebarInner = (isMobile: boolean) => {
    const compactRail = !isMobile && isCollapsed;
    const avatarLetter = getAvatarLetter(currentUser?.role, currentUser?.name);
    const totalWeeks = group?.track?.totalWeeks || (currentUser?.programLevel === "PVS" ? 15 : 18);

    return (
      <div className="flex flex-col h-full bg-canvas select-none">
        {/* 1. Top Brand & Gemini-style Expand/Collapse Morph Control */}
        <div
          className={`px-3.5 pt-3.5 pb-2 flex items-center shrink-0 ${compactRail ? "justify-center" : "justify-between gap-2"
            }`}
        >
          {compactRail ? (
            <button
              type="button"
              onClick={() => {
                hideRailTooltip();
                setIsCollapsed(false);
              }}
              aria-label="เปิดแถบด้านข้าง"
              {...getTooltipHandlers("เปิดแถบด้านข้าง", true)}
              className="group relative w-11 h-11 rounded-full flex items-center justify-center hover:bg-surface-tonal transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center shadow-sm transition-all duration-150 group-hover:opacity-0 group-hover:scale-75 group-focus-visible:opacity-0 group-focus-visible:scale-75">
                <GraduationCap className="w-[18px] h-[18px]" strokeWidth={2} />
              </span>
              <PanelLeftOpen
                className="w-[18px] h-[18px] text-ink absolute opacity-0 scale-75 transition-all duration-150 group-hover:opacity-100 group-hover:scale-100 group-focus-visible:opacity-100 group-focus-visible:scale-100"
                strokeWidth={1.75}
              />
            </button>
          ) : (
            <>
              <Link
                href="/dashboard"
                prefetch={LINK_PREFETCH}
                onClick={() => isMobile && handleMobileNavigate("/dashboard")}
                className="flex items-center gap-2.5 min-w-0 rounded-full px-1 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                title="ระบบบริหารจัดการวิชาโครงการ"
              >
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center shadow-sm shrink-0">
                  <GraduationCap className="w-[18px] h-[18px]" strokeWidth={2} />
                </div>
                <span className="text-[15px] font-bold text-ink tracking-tight truncate">
                  ระบบโครงงาน
                </span>
              </Link>

              <div className="flex items-center">
                {isMobile ? (
                  <button
                    type="button"
                    onClick={onCloseMobile}
                    aria-label="ปิดเมนู"
                    className="w-10 h-10 rounded-full flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-surface-tonal transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <X className="w-5 h-5" strokeWidth={1.75} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      hideRailTooltip();
                      setIsCollapsed(true);
                    }}
                    aria-label="ปิดแถบด้านข้าง"
                    {...getTooltipHandlers("ปิดแถบด้านข้าง", true)}
                    className="w-9 h-9 rounded-full flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-surface-tonal transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <PanelLeftClose className="w-[18px] h-[18px]" strokeWidth={1.75} />
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* 2. Scrollable Navigation — Priority-First Google Workspace IA */}
        <div
          onScroll={hideRailTooltip}
          className="px-3 py-2 space-y-5 flex-1 min-h-0 overflow-y-auto"
        >
          {/* PRIMARY WORKSPACE BY ROLE */}
          <div className="space-y-1">
            {renderNavLink("/dashboard", "ภาพรวม", Home, null, true, isMobile)}

            {/* ROLE: STUDENT */}
            {userRole === "STUDENT" && (
              <>
                {renderNavLink(
                  "/group",
                  "กลุ่ม & ที่ปรึกษา",
                  Users,
                  group?.isLocked
                    ? renderStatusDot("bg-emerald-500", "มีที่ปรึกษาแล้ว")
                    : renderStatusDot("bg-amber-500", "รอตอบรับ / ยังไม่มีที่ปรึกษา"),
                  false,
                  isMobile
                )}

                {renderNavLink(
                  "/defense",
                  "ทค.1 & สอบหัวข้อ",
                  CalendarCheck,
                  renderDefenseDot(),
                  false,
                  isMobile
                )}

                {/* Phase B: Post-Defense Active Deliverables */}
                {isDefensePassed ? (
                  <div className="pt-3 space-y-1">
                    {!compactRail && (
                      <div className="px-3.5 py-1 text-[11px] font-semibold text-ink-muted">
                        จัดทำเล่มและส่งงาน
                      </div>
                    )}

                    {/* Chapters 1-5 */}
                    {!compactRail ? (
                      <div>
                        <button
                          type="button"
                          onClick={() => toggleSection("CHAPTERS")}
                          className={`w-full flex items-center justify-between px-3.5 ${isMobile ? "min-h-[44px]" : "min-h-[40px]"
                            } text-[13px] font-medium rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${pathname.startsWith("/chapters")
                              ? "text-ink font-semibold bg-surface-tonal/70"
                              : "text-ink-secondary hover:text-ink hover:bg-surface-tonal"
                            }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <BookOpen
                              className={`w-[18px] h-[18px] shrink-0 ${pathname.startsWith("/chapters") ? "text-primary" : "text-ink-muted"
                                }`}
                              strokeWidth={1.75}
                            />
                            <span className="truncate">เล่มรายงาน (บทที่ 1–5)</span>
                          </div>
                          {openSections["CHAPTERS"] ? (
                            <ChevronDown className="w-4 h-4 text-ink-muted shrink-0" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-ink-muted shrink-0" />
                          )}
                        </button>

                        {openSections["CHAPTERS"] && (
                          <div className="mt-1 ml-5 pl-3 border-l border-hairline space-y-0.5">
                            {chaptersCategory?.tasks?.map((task: any) => {
                              const isActive = pathname === `/chapters/${task.code}`;
                              const info = taskStatuses[task.code];
                              return (
                                <Link
                                  key={task.id}
                                  href={`/chapters/${task.code}`}
                                  prefetch={LINK_PREFETCH}
                                  onClick={() =>
                                    isMobile && handleMobileNavigate(`/chapters/${task.code}`)
                                  }
                                  className={`flex items-center justify-between px-3 ${isMobile ? "min-h-[40px]" : "min-h-[34px]"
                                    } rounded-full text-xs transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${isActive
                                      ? "bg-surface text-primary font-semibold shadow-sm ring-1 ring-hairline"
                                      : "text-ink-secondary hover:text-ink hover:bg-surface-tonal"
                                    } ${!info?.isUnlocked ? "opacity-65" : ""}`}
                                >
                                  <span className="truncate pr-2">{task.title.split(":")[0]}</span>
                                  <div className="shrink-0 flex items-center">
                                    {renderStatusIndicator(task.code)}
                                  </div>
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ) : (
                      <Link
                        href="/chapters/CH1"
                        prefetch={LINK_PREFETCH}
                        aria-label="เล่มรายงาน (บทที่ 1–5)"
                        {...getTooltipHandlers("เล่มรายงาน (บทที่ 1–5)", true)}
                        className={`w-11 h-11 mx-auto flex items-center justify-center rounded-full transition-all ${pathname.startsWith("/chapters")
                          ? "bg-surface text-primary shadow-sm ring-1 ring-hairline"
                          : "text-ink-muted hover:text-ink hover:bg-surface-tonal"
                          }`}
                      >
                        <BookOpen className="w-[18px] h-[18px]" strokeWidth={1.75} />
                      </Link>
                    )}

                    {/* TK2 Weekly Progress */}
                    {renderNavLink(
                      "/tk2",
                      `บันทึก ทค.2 (${totalWeeks} สัปดาห์)`,
                      FileSpreadsheet,
                      renderStatusIndicator("TK2"),
                      false,
                      isMobile
                    )}

                    {/* Course Assignments / Quiz */}
                    {renderNavLink(
                      "/assignments",
                      "สอบย่อย",
                      ClipboardCheck,
                      renderNumericBadge(badgeCounts?.assignmentsPending ?? 0, "bg-rose-500"),
                      false,
                      isMobile
                    )}

                    {/* Appendix */}
                    {!compactRail ? (
                      <div>
                        <button
                          type="button"
                          onClick={() => toggleSection("APPENDIX")}
                          className={`w-full flex items-center justify-between px-3.5 ${isMobile ? "min-h-[44px]" : "min-h-[40px]"
                            } text-[13px] font-medium rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${pathname.startsWith("/appendix")
                              ? "text-ink font-semibold bg-surface-tonal/70"
                              : "text-ink-secondary hover:text-ink hover:bg-surface-tonal"
                            }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Layers
                              className={`w-[18px] h-[18px] shrink-0 ${pathname.startsWith("/appendix") ? "text-primary" : "text-ink-muted"
                                }`}
                              strokeWidth={1.75}
                            />
                            <span className="truncate">ส่วนประกอบเล่ม</span>
                          </div>
                          {openSections["APPENDIX"] ? (
                            <ChevronDown className="w-4 h-4 text-ink-muted shrink-0" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-ink-muted shrink-0" />
                          )}
                        </button>

                        {openSections["APPENDIX"] && (
                          <div className="mt-1 ml-5 pl-3 border-l border-hairline space-y-0.5">
                            {appendixCategory?.tasks?.map((task: any) => {
                              const isActive = pathname === `/appendix/${task.code}`;
                              const info = taskStatuses[task.code];
                              return (
                                <Link
                                  key={task.id}
                                  href={`/appendix/${task.code}`}
                                  prefetch={LINK_PREFETCH}
                                  onClick={() =>
                                    isMobile && handleMobileNavigate(`/appendix/${task.code}`)
                                  }
                                  className={`flex items-center justify-between px-3 ${isMobile ? "min-h-[40px]" : "min-h-[34px]"
                                    } rounded-full text-xs transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${isActive
                                      ? "bg-surface text-primary font-semibold shadow-sm ring-1 ring-hairline"
                                      : "text-ink-secondary hover:text-ink hover:bg-surface-tonal"
                                    } ${!info?.isUnlocked ? "opacity-65" : ""}`}
                                >
                                  <span className="truncate pr-2">{task.title.split("(")[0]}</span>
                                  <div className="shrink-0 flex items-center">
                                    {renderStatusIndicator(task.code)}
                                  </div>
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ) : (
                      <Link
                        href={`/appendix/${appendixCategory?.tasks?.[0]?.code || "APP_ABSTRACT_TH"}`}
                        prefetch={LINK_PREFETCH}
                        aria-label="ส่วนประกอบเล่ม"
                        {...getTooltipHandlers("ส่วนประกอบเล่ม", true)}
                        className={`w-11 h-11 mx-auto flex items-center justify-center rounded-full transition-all ${pathname.startsWith("/appendix")
                          ? "bg-surface text-primary shadow-sm ring-1 ring-hairline"
                          : "text-ink-muted hover:text-ink hover:bg-surface-tonal"
                          }`}
                      >
                        <Layers className="w-[18px] h-[18px]" strokeWidth={1.75} />
                      </Link>
                    )}

                    {/* TK Forms */}
                    {renderNavLink("/tk-forms", "แบบฟอร์ม ทค.", FileText, null, false, isMobile)}
                  </div>
                ) : (
                  /* Phase A: Keep Sidebar Clean — Forms accessible + Locked stages tucked quietly */
                  <>
                    {renderNavLink("/tk-forms", "แบบฟอร์ม ทค.", FileText, null, false, isMobile)}

                    {!compactRail && (
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => toggleSection("LOCKED_PREVIEW")}
                          className="w-full flex items-center justify-between px-3.5 min-h-[34px] text-[11px] font-medium text-ink-muted hover:text-ink rounded-full hover:bg-surface-tonal transition-colors"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Lock className="w-3 h-3" strokeWidth={1.75} />
                            <span>หลังผ่านสอบหัวข้อ</span>
                          </span>
                          {openSections["LOCKED_PREVIEW"] ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                        </button>

                        {openSections["LOCKED_PREVIEW"] && (
                          <div className="mt-1 ml-4 pl-2.5 border-l border-hairline space-y-0.5 opacity-75">
                            <Link
                              href="/chapters/CH1"
                              prefetch={LINK_PREFETCH}
                              onClick={() => isMobile && handleMobileNavigate("/chapters/CH1")}
                              className="flex items-center justify-between px-3 min-h-[34px] rounded-full text-xs text-ink-muted hover:text-ink hover:bg-surface-tonal transition"
                            >
                              <span>เล่มรายงาน บทที่ 1–5</span>
                              <Lock className="w-3 h-3" />
                            </Link>
                            <Link
                              href="/tk2"
                              prefetch={LINK_PREFETCH}
                              onClick={() => isMobile && handleMobileNavigate("/tk2")}
                              className="flex items-center justify-between px-3 min-h-[34px] rounded-full text-xs text-ink-muted hover:text-ink hover:bg-surface-tonal transition"
                            >
                              <span>บันทึก ทค.2 ({totalWeeks} สัปดาห์)</span>
                              <Lock className="w-3 h-3" />
                            </Link>
                            <Link
                              href="/assignments"
                              prefetch={LINK_PREFETCH}
                              onClick={() => isMobile && handleMobileNavigate("/assignments")}
                              className="flex items-center justify-between px-3 min-h-[34px] rounded-full text-xs text-ink-muted hover:text-ink hover:bg-surface-tonal transition"
                            >
                              <span>สอบย่อย</span>
                              <Lock className="w-3 h-3" />
                            </Link>
                            <Link
                              href={`/appendix/${appendixCategory?.tasks?.[0]?.code || "APP_ABSTRACT_TH"}`}
                              prefetch={LINK_PREFETCH}
                              onClick={() =>
                                isMobile &&
                                handleMobileNavigate(
                                  `/appendix/${appendixCategory?.tasks?.[0]?.code || "APP_ABSTRACT_TH"}`
                                )
                              }
                              className="flex items-center justify-between px-3 min-h-[34px] rounded-full text-xs text-ink-muted hover:text-ink hover:bg-surface-tonal transition"
                            >
                              <span>ส่วนประกอบเล่ม</span>
                              <Lock className="w-3 h-3" />
                            </Link>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </>
            )}

            {/* ROLE: ADVISOR (อาจารย์ — แยกหมวดที่ปรึกษา vs ผู้เชี่ยวชาญ) */}
            {userRole === "ADVISOR" && (
              <>
                {!compactRail && (
                  <div className="px-3.5 pt-2 pb-1 text-[11px] font-semibold text-ink-muted">
                    งานอาจารย์ที่ปรึกษา
                  </div>
                )}
                {renderNavLink(
                  "/advisor/requests",
                  "คำขอเป็นที่ปรึกษา",
                  Users,
                  renderNumericBadge(badgeCounts?.advisorRequestsPending ?? 0, "bg-rose-500"),
                  false,
                  isMobile
                )}
                {renderNavLink(
                  "/review/tier1",
                  "คิวตรวจเอกสาร",
                  ClipboardList,
                  renderNumericBadge(
                    badgeCounts?.tier1Pending ?? reviewCounts.tier1Pending,
                    "bg-amber-500"
                  ),
                  false,
                  isMobile
                )}
                {renderNavLink("/projects", "โครงงานในความดูแล", FolderOpen, null, false, isMobile)}

                {!compactRail && (
                  <div className="px-3.5 pt-3 pb-1 text-[11px] font-semibold text-ink-muted">
                    งานกรรมการสอบ / ผู้เชี่ยวชาญ
                  </div>
                )}
                {renderNavLink(
                  "/defense",
                  "คำเชิญ & การสอบ",
                  CalendarCheck,
                  renderNumericBadge(badgeCounts?.expertInvitesPending ?? 0, "bg-violet-600"),
                  false,
                  isMobile
                )}
              </>
            )}

            {/* ROLE: INSTRUCTOR */}
            {userRole === "INSTRUCTOR" && (
              <>
                {!compactRail && (
                  <div className="px-3.5 pt-2 pb-1 text-[11px] font-semibold text-ink-muted">
                    งานอาจารย์ประจำวิชา
                  </div>
                )}
                {renderNavLink(
                  "/defense",
                  "การสอบ (ทค.1 / ทค.3)",
                  CalendarCheck,
                  renderNumericBadge(badgeCounts?.instructorDefensePending ?? 0, "bg-amber-500"),
                  false,
                  isMobile
                )}
                {renderNavLink(
                  "/review/tier2",
                  "คิวอนุมัติเอกสาร",
                  ClipboardList,
                  renderNumericBadge(
                    badgeCounts?.tier2Pending ?? reviewCounts.tier2Pending,
                    "bg-blue-600"
                  ),
                  false,
                  isMobile
                )}
                {renderNavLink(
                  "/assignments",
                  "สอบย่อย",
                  ClipboardCheck,
                  renderNumericBadge(badgeCounts?.assignmentsPending ?? 0, "bg-emerald-600"),
                  false,
                  isMobile
                )}
                {renderNavLink("/projects", "คลังโครงงานในสาขา", FolderOpen, null, false, isMobile)}
                {renderNavLink("/instructor/schedule", "ตั้งค่ารอบ ทค.2", SlidersHorizontal, null, false, isMobile)}
              </>
            )}

            {/* ROLE: ADMIN */}
            {userRole === "ADMIN" && (
              <>
                {renderNavLink("/admin/students", "รายชื่อนักศึกษา", Users, null, false, isMobile)}
                {renderNavLink("/admin/teachers", "รายชื่อคณาจารย์", GraduationCap, null, false, isMobile)}
                {renderNavLink("/projects", "คลังโครงงาน", FolderOpen, null, false, isMobile)}
                {renderNavLink("/defense", "ทค.1 & สอบหัวข้อ", CalendarCheck, null, false, isMobile)}
                {renderNavLink("/assignments", "สอบย่อย", ClipboardCheck, null, false, isMobile)}
                {renderNavLink("/instructor/schedule", "ตั้งค่ารอบ ทค.2", SlidersHorizontal, null, false, isMobile)}
              </>
            )}
          </div>

          {/* INDEPENDENT ROLE: DEPARTMENT HEAD */}
          {(currentUser?.isDepartmentHead || userRole === "ADMIN" || currentUser?.isAdmin) && (
            <div className="space-y-1">
              {!compactRail && (
                <div className="px-3.5 py-1 text-[11px] font-semibold text-primary">
                  หัวหน้าแผนกวิชา
                </div>
              )}
              {renderNavLink(
                "/dept-head/dashboard",
                "แดชบอร์ดแผนกวิชา",
                Home,
                null,
                true,
                isMobile
              )}
              {renderNavLink(
                "/dept-head/approvals",
                "อนุมัติ ทค.1 (แผนก)",
                ShieldCheck,
                renderNumericBadge(badgeCounts?.deptHeadPending ?? 0, "bg-violet-600"),
                false,
                isMobile
              )}
              {renderNavLink(
                "/dept-head/projects",
                "คลังโครงงานทั้งแผนก",
                FolderOpen,
                null,
                false,
                isMobile
              )}
            </div>
          )}

          {/* SECONDARY: ANNOUNCEMENTS & PERSONAL SETTINGS */}
          <div className="space-y-1">
            {!compactRail && (
              <div className="px-3.5 py-1 text-[11px] font-semibold text-ink-muted">
                ข่าวสารและการตั้งค่า
              </div>
            )}
            {renderNavLink("/announcements", "ประกาศรายวิชา", Megaphone, null, false, isMobile)}
            {userRole !== "STUDENT" &&
              renderNavLink(
                "/settings",
                "โปรไฟล์และลายเซ็น",
                Settings,
                null,
                false,
                isMobile
              )}
          </div>
        </div>

        {/* 3. Bottom Pinned User Profile Footer */}
        {currentUser && (
          <div className="p-3 shrink-0 mt-auto">
            {!compactRail ? (
              <div className="flex items-center justify-between gap-2.5 px-2 py-1.5 rounded-2xl hover:bg-surface-tonal/70 transition-colors">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-full bg-slate-800 text-white flex items-center justify-center font-semibold text-xs shrink-0">
                    {avatarLetter}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-ink truncate leading-tight">
                      {currentUser.name}
                    </p>
                    <p className="text-[11px] text-ink-muted truncate mt-0.5">
                      {getRoleLabel(currentUser.role)}
                      {currentUser.isDepartmentHead ? " • หัวหน้าแผนก" : ""}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={isPending}
                  title="ออกจากระบบ"
                  aria-label="ออกจากระบบ"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-ink-muted hover:text-status-danger-fg hover:bg-status-danger-bg transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <LogOut className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={isPending}
                  aria-label="ออกจากระบบ"
                  {...getTooltipHandlers("ออกจากระบบ", true)}
                  className="w-10 h-10 rounded-full flex items-center justify-center text-ink-muted hover:text-status-danger-fg hover:bg-status-danger-bg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <LogOut className="w-[18px] h-[18px]" strokeWidth={1.75} />
                </button>
                <div
                  tabIndex={0}
                  aria-label={`${currentUser.name} (${getRoleLabel(currentUser.role)})`}
                  {...getTooltipHandlers(
                    `${currentUser.name} (${getRoleLabel(currentUser.role)})`,
                    true
                  )}
                  className="w-9 h-9 rounded-full bg-slate-800 text-white flex items-center justify-center font-semibold text-xs shrink-0 cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {avatarLetter}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Desktop: Permanent Collapsible Rail / Expanded Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 h-full transition-all duration-300 ease-in-out z-40 ${isCollapsed ? "w-[72px]" : "w-[268px]"
          }`}
      >
        {renderSidebarInner(false)}
      </aside>

      {/* Global Fixed Floating Pill Tooltip */}
      {railTooltip && (
        <div
          role="tooltip"
          style={{ top: railTooltip.top, left: railTooltip.left }}
          className="hidden md:block fixed -translate-y-1/2 px-3 py-1.5 rounded-full bg-slate-900 text-white text-xs font-medium whitespace-nowrap shadow-lg pointer-events-none z-[60]"
        >
          {railTooltip.label}
        </div>
      )}

      {/* Mobile: Full-screen Menu underneath Main View (parallax reveal like Gemini mobile app) */}
      <aside
        role="dialog"
        aria-modal={mobileOpen ? "true" : undefined}
        aria-hidden={!mobileOpen}
        aria-label="เมนูนำทาง"
        style={{
          transform: mobileDrawerVisible
            ? "translateX(calc(-18% + var(--drawer-p, 0) * 18%))"
            : "translateX(-18%)",
          opacity: mobileDrawerVisible ? "calc(0.4 + var(--drawer-p, 0) * 0.6)" : 0,
        }}
        className={`fixed inset-0 z-20 md:hidden w-full h-full bg-canvas ${mobileDrawerVisible ? "visible" : "invisible pointer-events-none"
          } ${mobileOpen ? "pointer-events-auto" : "pointer-events-none"} ${isDraggingMobile
            ? ""
            : "transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          }`}
      >
        {mobileDrawerVisible ? renderSidebarInner(true) : null}
      </aside>
    </>
  );
}
