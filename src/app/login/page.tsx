import { getDemoUsers } from "@/lib/auth";
import { loginAction, switchDemoUserAction } from "@/actions/authActions";
import { GraduationCap, Lock, User, ArrowRight, ShieldCheck, CheckCircle2 } from "lucide-react";

export default async function LoginPage() {
  const demoUsers = await getDemoUsers();

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl p-8 shadow-2xl border border-slate-100">
        <div className="text-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-600 to-blue-500 text-white flex items-center justify-center mx-auto mb-3 shadow-lg shadow-indigo-500/30">
            <GraduationCap className="w-8 h-8" />
          </div>
          <h1 className="text-xl font-black text-slate-800 tracking-tight">
            ระบบติดตามโครงงานนักศึกษา
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Student Project Management System (SPM)
          </p>
        </div>

        {/* Regular Login Form */}
        <form
          action={async (formData) => {
            "use server";
            await loginAction(formData);
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              ชื่อผู้ใช้งาน (รหัสนักศึกษา / รหัสอาจารย์):
            </label>
            <div className="relative">
              <input
                type="text"
                name="username"
                required
                defaultValue="65010001"
                placeholder="เช่น 65010001 หรือ instructor"
                className="w-full text-xs p-3 pl-10 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
              />
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              รหัสผ่าน:
            </label>
            <div className="relative">
              <input
                type="password"
                name="password"
                required
                defaultValue="password123"
                placeholder="••••••••"
                className="w-full text-xs p-3 pl-10 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-xl font-bold text-xs text-white bg-indigo-600 hover:bg-indigo-700 transition shadow-md shadow-indigo-600/20"
          >
            เข้าสู่ระบบ
          </button>
        </form>

        {/* Quick Demo Switcher Section */}
        <div className="mt-8 pt-6 border-t border-slate-100">
          <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider text-center mb-3">
            หรือคลิกเข้าใช้งานด่วนด้วยบัญชีจำลอง (1-Click Login):
          </p>

          <div className="grid grid-cols-2 gap-2 text-left">
            {demoUsers.map((u) => (
              <form key={u.id} action={switchDemoUserAction.bind(null, u.id)}>
                <button
                  type="submit"
                  className="w-full p-2.5 rounded-xl border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40 text-left transition text-xs group"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 group-hover:text-indigo-700">
                      {u.role === "STUDENT"
                        ? "👨‍🎓 นศ. " + u.username
                        : u.role === "ADVISOR"
                        ? "👨‍🏫 " + u.name.split(" ")[1]
                        : u.role === "INSTRUCTOR"
                        ? "👑 อาจารย์ประจำวิชา"
                        : "⚙️ แอดมิน"}
                    </span>
                    <ArrowRight className="w-3 h-3 text-slate-400 group-hover:text-indigo-600 opacity-0 group-hover:opacity-100 transition" />
                  </div>
                  <span className="text-[10px] text-slate-400 block truncate mt-0.5">
                    {u.role}
                  </span>
                </button>
              </form>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
