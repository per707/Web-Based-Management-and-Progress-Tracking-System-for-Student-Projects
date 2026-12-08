"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { loginAction, switchDemoUserAction } from "@/actions/authActions";
import { DeptLogoBadge } from "@/components/DeptLogoBadge";
import {
  Lock,
  User,
  ArrowRight,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  GraduationCap,
  Users,
  Eye,
  EyeOff,
  ChevronDown,
  Settings,
  Loader2,
} from "lucide-react";

interface DemoUserItem {
  id: string;
  name: string;
  role: string;
  username: string;
  studentCode?: string | null;
  isDepartmentHead?: boolean;
  isAdmin?: boolean;
  programLevel?: string | null;
  majorCode?: string | null;
  instructedTracks?: Array<{ code: string; level: string; majorName: string }>;
}

type DemoRoleFilter = "ALL" | "INSTRUCTOR_ADMIN" | "ADVISOR" | "STUDENT";

function getDemoUserRoleMeta(u: DemoUserItem): {
  roleTag: string;
  subtitle: string;
  avatarCls: string;
  tagCls: string;
  kind: "admin" | "instructor" | "advisor" | "student";
} {
  if (u.role === "ADMIN" || u.isAdmin) {
    return {
      roleTag: "ผู้ดูแลระบบ",
      subtitle: u.username,
      avatarCls: "bg-slate-100 text-slate-700",
      tagCls: "bg-status-neutral-bg text-status-neutral-fg",
      kind: "admin",
    };
  }
  if (u.role === "INSTRUCTOR") {
    const trackNames = u.instructedTracks?.length
      ? u.instructedTracks
          .map((t) => `${t.level === "PVC" ? "ปวช." : "ปวส."} ${t.majorName}`)
          .join(", ")
      : "อาจารย์ประจำวิชา";
    return {
      roleTag: u.isDepartmentHead ? "ประจำวิชา • หัวหน้าแผนก" : "ประจำวิชา",
      subtitle: `${u.username} • ${trackNames}`,
      avatarCls: u.isDepartmentHead
        ? "bg-violet-50 text-violet-700"
        : "bg-primary-container text-primary",
      tagCls: u.isDepartmentHead
        ? "bg-violet-50 text-violet-700"
        : "bg-primary-container text-primary",
      kind: "instructor",
    };
  }
  if (u.role === "ADVISOR") {
    return {
      roleTag: "ที่ปรึกษา / ผู้เชี่ยวชาญ",
      subtitle: u.username,
      avatarCls: "bg-emerald-50 text-emerald-700",
      tagCls: "bg-status-success-bg text-status-success-fg",
      kind: "advisor",
    };
  }

  const levelStr =
    u.programLevel === "PVC"
      ? "ปวช. (18w)"
      : u.programLevel === "PVS"
      ? "ปวส. (15w)"
      : "นักศึกษา";
  const majorStr =
    u.majorCode === "PVS_PROG"
      ? "โปรแกรมเมอร์"
      : u.majorCode === "PVS_NET"
      ? "เครือข่าย"
      : u.majorCode === "PVS_GAME"
      ? "เกมฯ"
      : u.majorCode === "PVS_TECH"
      ? "เทคโนโลยีสารสนเทศ"
      : "เทคโนโลยีคอมฯ";

  return {
    roleTag: `${levelStr} ${majorStr}`,
    subtitle: u.studentCode ? `${u.username} (${u.studentCode})` : u.username,
    avatarCls: "bg-sky-50 text-sky-700",
    tagCls: "bg-status-info-bg text-status-info-fg",
    kind: "student",
  };
}

export function LoginFormClient({
  demoUsers,
  passwordChangedNotice = false,
}: {
  demoUsers: DemoUserItem[];
  passwordChangedNotice?: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeUsername, setActiveUsername] = useState<string>("");
  const [activePassword, setActivePassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [showDemo, setShowDemo] = useState<boolean>(false);
  const [demoFilter, setDemoFilter] = useState<DemoRoleFilter>("ALL");

  const handleFormSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    const fd = new FormData();
    fd.append("username", activeUsername);
    fd.append("password", activePassword);

    startTransition(async () => {
      const res = await loginAction(fd);
      if (res?.error) {
        setErrorMsg(res.error);
      }
    });
  };

  const handleQuickLogin = (usernameOrId: string) => {
    setErrorMsg(null);
    startTransition(async () => {
      const res = await switchDemoUserAction(usernameOrId);
      if (res?.error) {
        setErrorMsg(res.error);
      }
    });
  };

  const instructorsAndAdmin = demoUsers.filter(
    (u) => u.role === "INSTRUCTOR" || u.role === "ADMIN"
  );
  const advisors = demoUsers.filter((u) => u.role === "ADVISOR");
  const students = demoUsers.filter((u) => u.role === "STUDENT");

  const visibleDemoUsers =
    demoFilter === "INSTRUCTOR_ADMIN"
      ? instructorsAndAdmin
      : demoFilter === "ADVISOR"
      ? advisors
      : demoFilter === "STUDENT"
      ? students
      : demoUsers;

  const renderRoleIcon = (kind: "admin" | "instructor" | "advisor" | "student") => {
    switch (kind) {
      case "admin":
        return <Settings className="w-4 h-4" strokeWidth={1.75} />;
      case "instructor":
        return <ShieldCheck className="w-4 h-4" strokeWidth={1.75} />;
      case "advisor":
        return <GraduationCap className="w-4 h-4" strokeWidth={1.75} />;
      default:
        return <Users className="w-4 h-4" strokeWidth={1.75} />;
    }
  };

  return (
    <div className="space-y-3.5">
      {/* Main Google M3 Light Landscape Sign-In Card */}
      <div className="bg-surface rounded-[28px] border border-hairline/90 shadow-[0_1px_3px_rgba(15,23,42,0.04),0_12px_32px_-16px_rgba(15,23,42,0.08)] p-6 sm:p-9 md:p-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-7 md:gap-10 items-start">
          {/* Left Column: M3 Brand Mark & Context */}
          <div className="md:col-span-5 space-y-4">
            <DeptLogoBadge className="" />

            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-[28px] font-semibold text-ink tracking-tight leading-tight">
                เข้าสู่ระบบ
              </h1>
              <p className="text-sm font-medium text-ink-secondary">
                ระบบติดตามโครงงานนักศึกษา
              </p>
              <p className="text-xs text-ink-muted leading-relaxed">
                แผนกวิชาเทคโนโลยีคอมพิวเตอร์ • ปวช. 18 สัปดาห์ / ปวส. 15 สัปดาห์
              </p>
            </div>

            <div className="hidden md:block pt-2">
              <div className="p-3.5 rounded-2xl bg-canvas/80 border border-hairline/70 text-[11px] text-ink-muted leading-relaxed">
                รองรับบัญชีนักศึกษา อาจารย์ที่ปรึกษา อาจารย์ประจำวิชา และผู้ดูแลระบบ
              </div>
            </div>
          </div>

          {/* Right Column: Sign-In Form */}
          <div className="md:col-span-7">
            {passwordChangedNotice && !errorMsg && (
              <div className="mb-5 p-3.5 rounded-2xl bg-status-success-bg text-status-success-fg border border-emerald-200 text-xs font-medium flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                <span className="leading-relaxed">
                  เปลี่ยนรหัสผ่านเรียบร้อยแล้ว ระบบออกจากระบบทุกอุปกรณ์เพื่อความปลอดภัย กรุณาเข้าสู่ระบบใหม่ด้วยรหัสผ่านใหม่
                </span>
              </div>
            )}

            {errorMsg && (
              <div className="mb-5 p-3.5 rounded-2xl bg-status-danger-bg text-status-danger-fg text-xs font-medium flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="login-username"
                  className="block text-xs font-semibold text-ink-secondary"
                >
                  ชื่อผู้ใช้งาน หรือ รหัสนักศึกษา 11 หลัก
                </label>
                <div className="relative">
                  <input
                    id="login-username"
                    type="text"
                    name="username"
                    required
                    autoComplete="username"
                    value={activeUsername}
                    onChange={(e) => setActiveUsername(e.target.value)}
                    placeholder="กรอกชื่อผู้ใช้งาน หรือ รหัสนักศึกษา 11 หลัก"
                    className="w-full h-12 pl-11 pr-4 rounded-2xl border border-hairline bg-surface text-sm text-ink placeholder:text-ink-muted/80 focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition"
                  />
                  <User
                    className="w-4 h-4 text-ink-muted absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                    strokeWidth={1.75}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-ink-secondary"
                >
                  รหัสผ่าน
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    name="password"
                    required
                    autoComplete="current-password"
                    value={activePassword}
                    onChange={(e) => setActivePassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-12 pl-11 pr-11 rounded-2xl border border-hairline bg-surface text-sm text-ink placeholder:text-ink-muted/80 focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition"
                  />
                  <Lock
                    className="w-4 h-4 text-ink-muted absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                    strokeWidth={1.75}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-ink-muted hover:text-ink hover:bg-canvas transition absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" strokeWidth={1.75} />
                    ) : (
                      <Eye className="w-4 h-4" strokeWidth={1.75} />
                    )}
                  </button>
                </div>

                <div className="pt-0.5">
                  <Link
                    href="/forgot-password"
                    className="inline-block text-xs font-semibold text-primary hover:underline"
                  >
                    ลืมรหัสผ่านนักศึกษา?
                  </Link>
                </div>
              </div>

              {/* Google M3 Bottom Action Row */}
              <div className="pt-3 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5">
                <Link
                  href="/register"
                  className="min-h-[42px] px-4 py-2 rounded-full text-xs sm:text-sm font-semibold text-primary hover:bg-primary-container/70 inline-flex items-center justify-center transition"
                >
                  ลงทะเบียนนักศึกษาใหม่
                </Link>

                <button
                  type="submit"
                  disabled={isPending}
                  className="min-h-[44px] px-7 py-2.5 rounded-full text-sm font-semibold text-white bg-primary hover:bg-primary-hover active:scale-[0.99] disabled:opacity-60 transition shadow-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>กำลังเข้าสู่ระบบ...</span>
                    </>
                  ) : (
                    <span>เข้าสู่ระบบ</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Collapsible Quiet M3 Tonal Demo Login Drawer */}
      {demoUsers.length > 0 && (
        <div className="bg-surface/85 border border-hairline rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <button
            type="button"
            aria-expanded={showDemo}
            onClick={() => setShowDemo((prev) => !prev)}
            className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-surface transition cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-canvas text-ink-secondary flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-semibold text-ink truncate">
                  เข้าใช้งานด่วนด้วยบัญชีจำลอง
                </p>
                <p className="text-[11px] text-ink-muted truncate">
                  เข้าสู่ระบบด่วนด้วยคลิกเดียว • {demoUsers.length} บัญชีทดสอบแยกตามบทบาท
                </p>
              </div>
            </div>

            <span className="w-8 h-8 rounded-full bg-canvas border border-hairline flex items-center justify-center text-ink-secondary shrink-0">
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-200 ${
                  showDemo ? "rotate-180" : ""
                }`}
              />
            </span>
          </button>

          {showDemo && (
            <div className="px-4 sm:px-5 pb-4 pt-3 border-t border-hairline/80 space-y-3 animate-crossfade">
              {/* Role Filter Chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { key: "ALL" as const, label: `ทั้งหมด (${demoUsers.length})` },
                  ...(instructorsAndAdmin.length > 0
                    ? [
                        {
                          key: "INSTRUCTOR_ADMIN" as const,
                          label: `ประจำวิชา / แอดมิน (${instructorsAndAdmin.length})`,
                        },
                      ]
                    : []),
                  ...(advisors.length > 0
                    ? [
                        {
                          key: "ADVISOR" as const,
                          label: `ที่ปรึกษา (${advisors.length})`,
                        },
                      ]
                    : []),
                  ...(students.length > 0
                    ? [
                        {
                          key: "STUDENT" as const,
                          label: `นักศึกษา (${students.length})`,
                        },
                      ]
                    : []),
                ].map((chip) => {
                  const isActive = demoFilter === chip.key;
                  return (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() => setDemoFilter(chip.key)}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                        isActive
                          ? "bg-primary text-white shadow-2xs"
                          : "bg-canvas text-ink-secondary hover:bg-surface-tonal"
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              {/* Clean Tonal Account List */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-0.5">
                {visibleDemoUsers.map((u) => {
                  const meta = getDemoUserRoleMeta(u);
                  return (
                    <button
                      key={u.username}
                      type="button"
                      disabled={isPending}
                      onClick={() => handleQuickLogin(u.username)}
                      className="w-full p-3 rounded-2xl bg-canvas/60 hover:bg-surface border border-hairline/80 hover:border-emerald-300 text-left transition text-xs group disabled:opacity-60 cursor-pointer flex items-center gap-3"
                    >
                      <span
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${meta.avatarCls}`}
                      >
                        {renderRoleIcon(meta.kind)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-semibold text-ink group-hover:text-primary truncate">
                            {u.name}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 shrink-0 text-ink-muted group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${meta.tagCls}`}
                          >
                            {meta.roleTag}
                          </span>
                          <span className="text-[10px] text-ink-muted truncate">
                            {meta.subtitle}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
