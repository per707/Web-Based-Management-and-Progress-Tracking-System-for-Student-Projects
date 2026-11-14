import { FileText, Download, AlertCircle, ArrowLeft } from "lucide-react";
import Link from "next/link";

export default function TkFormsInfoPage() {
  const forms = [
    {
      code: "ทค.1",
      title: "แบบเสนอขออนุมัติโครงงานและแต่งตั้งอาจารย์ที่ปรึกษา",
      desc: "ใช้สำหรับนำเสนอหัวข้อและวัตถุประสงค์เพื่อขอความเห็นชอบจากอาจารย์ที่ปรึกษาตัวจริง (ดำเนินการเอกสารกระดาษภายนอกระบบ)",
      status: "เอกสารภายนอก",
    },
    {
      code: "ทค.2",
      title: "แบบรายงานความก้าวหน้าการดำเนินงานโครงงาน (18 สัปดาห์)",
      desc: "ส่งผ่านระบบออนไลน์ทุกสัปดาห์ปัจจุบัน และผ่านการตรวจแบบ 2 ด่าน",
      status: "ส่งในระบบ",
      link: "/tk2",
    },
    {
      code: "ทค.3",
      title: "แบบขออนุมัติสอบความก้าวหน้าโครงงาน",
      desc: "ใช้ยื่นขอสอบความก้าวหน้าเมื่อพัฒนาโครงงานได้ตามเกณฑ์ โดยอาจารย์ประจำวิชาจะเป็นผู้ประกาศกำหนดการสอบ",
      status: "เอกสารภายนอก",
    },
    {
      code: "ทค.4",
      title: "แบบขออนุมัติสอบป้องกันโครงงานฉบับสมบูรณ์",
      desc: "ใช้ยื่นขอสอบป้องกันเล่มสมบูรณ์เมื่อผ่านการตรวจบทที่ 1–5 ครบถ้วน",
      status: "เอกสารภายนอก",
    },
    {
      code: "ทค.5",
      title: "แบบรับรองการแก้ไขเล่มโครงงานฉบับสมบูรณ์",
      desc: "ใช้ให้อาจารย์ที่ปรึกษาและคณะกรรมการลงนามรับรองการแก้ไขเล่มสมบูรณ์ขั้นสุดท้าย",
      status: "เอกสารภายนอก",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600 mb-2"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          กลับสู่หน้าหลัก
        </Link>
        <h2 className="text-2xl font-black text-slate-800 tracking-tight">
          หมวดแบบฟอร์ม ทค. (เอกสารประกอบโครงงาน)
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          ทค.1, 3, 4, 5 ดำเนินการเอกสารกระดาษภายนอกระบบ ส่วน ทค.2 รายงานความก้าวหน้ารายสัปดาห์ส่งผ่านระบบ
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
                  เปิดหน้าส่งงาน ทค.2 →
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

