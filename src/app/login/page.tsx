import { getDemoUsers } from "@/lib/auth";
import { LoginFormClient } from "@/components/LoginFormClient";
import { GraduationCap } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const demoUsers = await getDemoUsers();

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-100">
        <div className="text-center mb-6">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-600 to-blue-500 text-white flex items-center justify-center mx-auto mb-3 shadow-lg shadow-indigo-500/30">
            <GraduationCap className="w-8 h-8" />
          </div>
          <h1 className="text-xl font-black text-slate-800 tracking-tight">
            ระบบติดตามโครงงานนักศึกษา
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Student Project Management System (ปวช. 18 สัปดาห์ • ปวส. 15 สัปดาห์)
          </p>
        </div>

        <LoginFormClient demoUsers={demoUsers} />
      </div>
    </div>
  );
}
