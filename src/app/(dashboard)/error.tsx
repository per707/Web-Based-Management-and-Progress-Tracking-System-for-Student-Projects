"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw, Home } from "lucide-react";
import Link from "next/link";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log the error for client telemetry / observability
    console.error("Dashboard error boundary caught:", error);
  }, [error]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white border border-rose-200 rounded-3xl p-8 shadow-sm text-center space-y-6">
        <div className="w-16 h-16 bg-rose-50 border border-rose-100 text-rose-600 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
          <AlertTriangle className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <h2 className="text-xl font-black text-slate-800 tracking-tight">
            เกิดข้อผิดพลาดในการโหลดข้อมูล
          </h2>
          <p className="text-sm text-slate-500 leading-relaxed">
            ระบบไม่สามารถเชื่อมต่อหรือดึงข้อมูลจากเซิร์ฟเวอร์ได้ในขณะนี้
            อาจเกิดจากสัญญาณเครือข่ายขัดข้องชั่วคราว หรือการเชื่อมต่อฐานข้อมูลล่าช้า
          </p>
        </div>

        {error.digest && (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-400 font-mono select-all">
            รหัสอ้างอิง: {error.digest}
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            onClick={() => reset()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl shadow-sm transition-colors active:scale-95 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>ลองใหม่อีกครั้ง</span>
          </button>
          <Link
            href="/dashboard"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold rounded-xl transition-colors active:scale-95"
          >
            <Home className="w-4 h-4" />
            <span>กลับหน้าหลัก</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
