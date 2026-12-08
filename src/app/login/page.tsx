import { getDemoUsers } from "@/lib/auth";
import { LoginFormClient } from "@/components/LoginFormClient";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ pwChanged?: string }>;
}) {
  const [demoUsers, params] = await Promise.all([getDemoUsers(), searchParams]);

  return (
    <div className="min-h-screen bg-canvas flex flex-col items-center justify-center p-4 sm:p-6 md:p-8">
      <div className="w-full max-w-[900px] space-y-4">
        <LoginFormClient
          demoUsers={demoUsers}
          passwordChangedNotice={params?.pwChanged === "1"}
        />

        <footer className="px-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
          <span>แผนกวิชาเทคโนโลยีคอมพิวเตอร์</span>
          <span>ระบบบริหารจัดการวิชาโครงงาน (ปวช. / ปวส.)</span>
        </footer>
      </div>
    </div>
  );
}
