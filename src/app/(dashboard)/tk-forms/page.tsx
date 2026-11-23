"use client";

import { FileText, Download, AlertCircle, ArrowLeft } from "lucide-react";
import Link from "next/link";

export default function TkFormsInfoPage() {
  const forms = [
    {
      code: "ทค.1",
      title: "แบบเสนอขออนุมัติหัวข้อโครงงานและแต่งตั้งอาจารย์ที่ปรึกษา",
      desc: "ยื่นขออนุมัติ 3 ลำดับขั้น (อาจารย์ที่ปรึกษา → อาจารย์ประจำวิชา → หัวหน้าแผนก) ก่อนเข้าสอบนำเสนอหัวข้อ",
      status: "ยื่นและอนุมัติในระบบ",
      link: "/defense",
      linkLabel: "ไปหน้าขออนุมัติ ทค.1 & สอบหัวข้อ →",
    },
    {
      code: "ทค.2",
      title: "แบบรายงานความก้าวหน้าการดำเนินงานโครงงาน (ปวช. 18 สัปดาห์ / ปวส. 15 สัปดาห์)",
      desc: "ส่งผ่านระบบออนไลน์ทุกสัปดาห์ตามระยะเวลาของระดับชั้น ตรวจพิจารณา 2 ลำดับขั้น (ที่ปรึกษา → ประจำวิชา)",
      status: "ส่งในระบบ",
      link: "/tk2",
      linkLabel: "เปิดหน้าส่งงาน ทค.2 →",
    },
    {
      code: "ทค.3",
      title: "แบบคำร้องขอสอบประเมินโครงการ (สอบจบ)",
      desc: "ใช้ยื่นขอสอบประเมินผลโครงการเมื่อผ่านบทที่ 1–5 และ ทค.2 ครบถ้วนแล้ว (รอเปิดใช้งานในเฟส 2)",
      status: "เตรียมระบบเฟส 2",
    },
    {
      code: "ทค.4.1–4.3",
      title: "แบบประเมินผลวิชาโครงการ (ครูที่ปรึกษา / ครูประจำวิชา / ผู้เชี่ยวชาญ)",
      desc: "แบบประเมินผลจากคณะกรรมการ 3 ท่านในวันสอบประเมินโครงการ (รอเปิดใช้งานในเฟส 2)",
      status: "เตรียมระบบเฟส 2",
    },
    {
      code: "ทค.5",
      title: "แบบตรวจเอกสารรูปเล่มวิชาโครงการ (ก่อนเข้ารูปเล่มที่ร้าน)",
      desc: "แบบรับรองความถูกต้องของรูปเล่มสมบูรณ์ (ที่ปรึกษา → ประจำวิชา → หัวหน้าแผนก) (รอเปิดใช้งานในเฟส 2)",
      status: "เตรียมระบบเฟส 2",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600 mb-2 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          กลับสู่หน้าหลัก
        </Link>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-indigo-600" />
          <span className="text-xs font-bold text-indigo-700 uppercase tracking-wider">
            คลังเอกสารและแบบฟอร์มมาตรฐาน
          </span>
        </div>
        <h2 className="text-2xl font-black text-slate-800 tracking-tight mt-0.5">
          แบบฟอร์ม ทค. (เอกสารประกอบการจัดทำโครงงาน)
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          เอกสารแบบฟอร์ม ทค.1 – ทค.5 ตามระเบียบวิทยาลัย โดยแบบฟอร์ม ทค.2 ดำเนินการส่งผ่านระบบออนไลน์
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {forms.map((f) => (
          <div
            key={f.code}
            className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-black text-indigo-700 px-2 py-0.5 rounded bg-indigo-50 border border-indigo-100">
                  {f.code}
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    f.link
                      ? "bg-blue-100 text-blue-800"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {f.status}
                </span>
              </div>
              <h4 className="text-sm font-bold text-slate-800 mb-1">{f.title}</h4>
              <p className="text-xs text-slate-500 leading-relaxed">{f.desc}</p>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex justify-end">
              {f.link ? (
                <Link
                  href={f.link}
                  className="text-xs font-bold text-blue-600 hover:underline"
                >
                  {(f as { linkLabel?: string }).linkLabel || "เปิดดำเนินการ →"}
                </Link>
              ) : (
                <button
                  onClick={() => alert(`ดาวน์โหลดแบบฟอร์ม ${f.code} (ตัวอย่างแบบฟอร์มกระดาษ)`)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-indigo-600"
                >
                  <Download className="w-3.5 h-3.5" />
                  ดาวน์โหลดแบบฟอร์มเปล่า
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

