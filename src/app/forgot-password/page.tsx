import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { DeptLogoBadge } from "@/components/DeptLogoBadge";
import { ForgotPasswordClient } from "@/components/ForgotPasswordClient";

export const dynamic = "force-dynamic";

export default async function ForgotPasswordPage() {
  const user = await getSessionUser();
  if (user) {
    redirect("/dashboard");
  }

  return (
    <div className="min-h-screen bg-canvas flex flex-col items-center justify-center py-8 px-4">
      <div className="w-full max-w-[540px] space-y-4">
        <div className="bg-surface rounded-[28px] p-6 sm:p-8 border border-hairline/90 shadow-[0_1px_3px_rgba(15,23,42,0.04),0_12px_32px_-16px_rgba(15,23,42,0.08)]">
          <div className="text-center mb-6">
            <DeptLogoBadge />
            <h1 className="text-xl sm:text-2xl font-bold text-ink tracking-tight">
              ลืมรหัสผ่านนักศึกษา
            </h1>
            <p className="text-xs text-ink-muted mt-1 leading-relaxed">
              ยืนยันตัวตนด้วยรหัส OTP ทางอีเมลสถานศึกษา @utc.ac.th เพื่อตั้งรหัสผ่านใหม่
            </p>
          </div>

          <ForgotPasswordClient />
        </div>

        <footer className="px-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
          <span>แผนกวิชาเทคโนโลยีคอมพิวเตอร์</span>
          <span>ระบบบริหารจัดการวิชาโครงงาน ปวช. / ปวส.</span>
        </footer>
      </div>
    </div>
  );
}
