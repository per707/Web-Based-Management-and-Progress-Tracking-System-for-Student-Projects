"use client";

import { useState, useTransition } from "react";
import { loginAction, switchDemoUserAction } from "@/actions/authActions";
import {
  Lock,
  User,
  ArrowRight,
  AlertTriangle,
  ShieldCheck,
  GraduationCap,
  Users,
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

function getDemoUserRoleBadge(u: DemoUserItem): {
  title: string;
  subtitle: string;
  badgeCls: string;
} {
  if (u.role === "ADMIN" || u.isAdmin) {
    return {
      title: `⚙️ ${u.name}`,
      subtitle: `username: ${u.username} • ผู้ดูแลระบบ`,
      badgeCls: "border-slate-200 hover:border-slate-400 hover:bg-slate-50",
    };
  }
  if (u.role === "INSTRUCTOR") {
    const trackNames = u.instructedTracks?.length
      ? u.instructedTracks
          .map((t) => `${t.level === "PVC" ? "ปวช." : "ปวส."} ${t.majorName}`)
          .join(", ")
      : "อาจารย์ประจำวิชา";
    return {
      title: `${u.isDepartmentHead ? "👑🛡️" : "👑"} ${u.name}`,
      subtitle: `${u.username} • ${trackNames}${
        u.isDepartmentHead ? " + หัวหน้าแผนก" : ""
      }`,
      badgeCls: u.isDepartmentHead
        ? "border-violet-200 bg-violet-50/30 hover:border-violet-400 hover:bg-violet-50/70"
        : "border-indigo-100 hover:border-indigo-400 hover:bg-indigo-50/40",
    };
  }
  if (u.role === "ADVISOR") {
    return {
      title: `👨‍🏫 ${u.name}`,
      subtitle: `${u.username} • ที่ปรึกษา / ผู้เชี่ยวชาญ`,
      badgeCls: "border-emerald-100 hover:border-emerald-400 hover:bg-emerald-50/40",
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
      ? "เทคโนคอมฯ"
      : "เทคโนโลยีคอมฯ";

  return {
    title: `👨‍🎓 ${u.name}`,
    subtitle: `${u.username}${u.studentCode ? ` (${u.studentCode})` : ""} • ${levelStr} ${majorStr}`,
    badgeCls: "border-slate-200 hover:border-blue-400 hover:bg-blue-50/40",
  };
}

export function LoginFormClient({ demoUsers }: { demoUsers: DemoUserItem[] }) {
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeUsername, setActiveUsername] = useState<string>("");
  const [activePassword, setActivePassword] = useState<string>("password123");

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

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2 shadow-2xs">
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
          <span className="font-semibold leading-relaxed">{errorMsg}</span>
        </div>
      )}

      {/* Regular Login Form */}
      <form onSubmit={handleFormSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            ชื่อผู้ใช้งาน (Username หรือ รหัสนักศึกษา):
          </label>
          <div className="relative">
            <input
              type="text"
              name="username"
              required
              value={activeUsername}
              onChange={(e) => setActiveUsername(e.target.value)}
              placeholder="เช่น inst_prog, pvs_prog01, pvc01 หรือ 683010001"
              className="w-full text-xs p-3 pl-10 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
            />
            <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs font-bold text-slate-700">
              รหัสผ่าน:
            </label>
            <span className="text-[11px] text-slate-400">
              รหัสผ่านทดสอบเริ่มต้น: <code className="font-mono text-slate-600">password123</code>
            </span>
          </div>
          <div className="relative">
            <input
              type="password"
              name="password"
              required
              value={activePassword}
              onChange={(e) => setActivePassword(e.target.value)}
              placeholder="••••••••"
              className="w-full text-xs p-3 pl-10 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          </div>
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="w-full py-3 rounded-xl font-bold text-xs text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 transition shadow-md shadow-indigo-600/20"
        >
          {isPending ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ"}
        </button>
      </form>

      {/* Quick Demo Switcher Section */}
      {demoUsers.length > 0 && (
        <div className="pt-5 border-t border-slate-100 space-y-4">
          <div className="text-center">
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              คลิกเข้าใช้งานด่วนด้วยบัญชีจำลอง (1-Click Demo Login • {demoUsers.length} บัญชี)
            </p>
          </div>

          <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
            {/* Group 1: Instructors, Dept Head & Admin */}
            {instructorsAndAdmin.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-indigo-800 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                  <span>อาจารย์ประจำวิชา • หัวหน้าแผนก • แอดมิน</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {instructorsAndAdmin.map((u) => {
                    const info = getDemoUserRoleBadge(u);
                    return (
                      <button
                        key={u.username}
                        type="button"
                        disabled={isPending}
                        onClick={() => handleQuickLogin(u.username)}
                        className={`w-full p-2.5 rounded-xl border text-left transition text-xs group disabled:opacity-60 ${info.badgeCls}`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-slate-800 group-hover:text-indigo-700 truncate">
                            {info.title}
                          </span>
                          <ArrowRight className="w-3 h-3 shrink-0 text-slate-400 group-hover:text-indigo-600 opacity-0 group-hover:opacity-100 transition" />
                        </div>
                        <span className="text-[10px] text-slate-500 block truncate mt-0.5">
                          {info.subtitle}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Group 2: Eligible Advisors & Experts */}
            {advisors.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-emerald-800 flex items-center gap-1">
                  <GraduationCap className="w-3.5 h-3.5 text-emerald-600" />
                  <span>อาจารย์ที่ปรึกษา & กรรมการผู้เชี่ยวชาญ</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {advisors.map((u) => {
                    const info = getDemoUserRoleBadge(u);
                    return (
                      <button
                        key={u.username}
                        type="button"
                        disabled={isPending}
                        onClick={() => handleQuickLogin(u.username)}
                        className={`w-full p-2.5 rounded-xl border text-left transition text-xs group disabled:opacity-60 ${info.badgeCls}`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-slate-800 group-hover:text-emerald-700 truncate">
                            {info.title}
                          </span>
                          <ArrowRight className="w-3 h-3 shrink-0 text-slate-400 group-hover:text-emerald-600 opacity-0 group-hover:opacity-100 transition" />
                        </div>
                        <span className="text-[10px] text-slate-500 block truncate mt-0.5">
                          {info.subtitle}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Group 3: Students (PVC 18w & PVS 15w) */}
            {students.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-blue-800 flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-blue-600" />
                  <span>นักศึกษา (ปวช. 18 สัปดาห์ & ปวส. 15 สัปดาห์ 4 สาขา)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {students.map((u) => {
                    const info = getDemoUserRoleBadge(u);
                    return (
                      <button
                        key={u.username}
                        type="button"
                        disabled={isPending}
                        onClick={() => handleQuickLogin(u.username)}
                        className={`w-full p-2.5 rounded-xl border text-left transition text-xs group disabled:opacity-60 ${info.badgeCls}`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-slate-800 group-hover:text-blue-700 truncate">
                            {info.title}
                          </span>
                          <ArrowRight className="w-3 h-3 shrink-0 text-slate-400 group-hover:text-blue-600 opacity-0 group-hover:opacity-100 transition" />
                        </div>
                        <span className="text-[10px] text-slate-500 block truncate mt-0.5">
                          {info.subtitle}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
