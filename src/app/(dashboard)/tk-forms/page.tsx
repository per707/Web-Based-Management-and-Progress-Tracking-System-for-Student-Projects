import { ArrowLeft, CheckCircle2, Clock, FileText, Download } from "lucide-react";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export default async function TkFormsInfoPage() {
  const user = await getCurrentUser();
  const group =
    user?.role === "STUDENT" ? user.groupMemberships?.[0]?.group || null : null;

  const tk2ApprovedCount =
    group?.id
      ? await prisma.submission.count({
          where: {
            groupId: group.id,
            task: { code: "TK2" },
            weekNumber: { gt: 0 },
            status: "APPROVED",
          },
        })
      : 0;

  const totalWeeks =
    group?.track?.totalWeeks || (user?.programLevel === "PVS" ? 15 : 18);

  const tk1Status = group?.topicDefense?.tk1Status || "NOT_SUBMITTED";
  const tk1Url = group?.topicDefense?.tk1FileUrl || null;
  const isDefensePassed = group?.topicDefense?.status === "PASSED";

  const tk1Badge = !group
    ? {
        label: "เปิดใช้งานแล้ว",
        cls: "bg-status-info-bg text-status-info-fg",
      }
    : isDefensePassed
    ? {
        label: "ผ่านสอบหัวข้อแล้ว",
        cls: "bg-status-success-bg text-status-success-fg",
      }
    : tk1Status === "APPROVED"
    ? {
        label: "อนุมัติครบ 3 ท่านแล้ว",
        cls: "bg-status-success-bg text-status-success-fg",
      }
    : tk1Status === "NOT_SUBMITTED"
    ? {
        label: "ยังไม่ยื่นเอกสาร",
        cls: "bg-status-neutral-bg text-status-neutral-fg",
      }
    : {
        label: "กำลังดำเนินการ",
        cls: "bg-status-warning-bg text-status-warning-fg",
      };

  const tk2Badge = !group
    ? {
        label: "ส่งในระบบ",
        cls: "bg-status-info-bg text-status-info-fg",
      }
    : tk2ApprovedCount >= totalWeeks
    ? {
        label: `ผ่านครบ ${totalWeeks}/${totalWeeks} สัปดาห์`,
        cls: "bg-status-success-bg text-status-success-fg",
      }
    : {
        label: `ผ่านแล้ว ${tk2ApprovedCount}/${totalWeeks} สัปดาห์`,
        cls: "bg-status-info-bg text-status-info-fg",
      };

  const upcomingForms = [
    {
      code: "ทค.3",
      title: "แบบคำร้องขอสอบประเมินโครงการ (สอบจบ)",
      desc: "ใช้ยื่นขอสอบประเมินผลโครงการเมื่อผ่านบทที่ 1–5, ทค.2, ส่วนประกอบเล่ม และสอบย่อยครบถ้วนแล้ว",
    },
    {
      code: "ทค.4.1–4.3",
      title: "แบบประเมินผลวิชาโครงการ (ที่ปรึกษา / ประจำวิชา / ผู้เชี่ยวชาญ)",
      desc: "แบบประเมินผลจากคณะกรรมการ 3 ท่านในวันสอบประเมินผลโครงการ",
    },
    {
      code: "ทค.5",
      title: "แบบตรวจเอกสารรูปเล่มวิชาโครงการ (ก่อนเข้าเล่มฉบับสมบูรณ์)",
      desc: "แบบรับรองความถูกต้องของรูปเล่มสมบูรณ์ (ที่ปรึกษา → ประจำวิชา → หัวหน้าแผนก)",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-primary mb-2 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>กลับสู่หน้าหลัก</span>
        </Link>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-primary" />
          <span className="text-xs font-bold text-primary uppercase tracking-wider">
            คลังเอกสารและแบบฟอร์มมาตรฐาน
          </span>
        </div>
        <h2 className="text-2xl font-bold text-ink tracking-tight mt-0.5">
          แบบฟอร์ม ทค. (เอกสารประกอบการจัดทำโครงงาน)
        </h2>
        <p className="text-xs text-ink-muted mt-1">
          ติดตามสถานะและเข้าถึงเอกสารแบบฟอร์ม ทค.1–ทค.5 ตามลำดับขั้นของวิชาโครงงาน
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* TK1 Card */}
        <div className="p-5 rounded-3xl bg-surface border border-hairline shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-primary px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200">
                ทค.1
              </span>
              <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${tk1Badge.cls}`}>
                {tk1Badge.label}
              </span>
            </div>
            <h4 className="text-sm font-bold text-ink">
              แบบเสนอขออนุมัติหัวข้อโครงงานและแต่งตั้งอาจารย์ที่ปรึกษา
            </h4>
            <p className="text-xs text-ink-secondary leading-relaxed">
              ยื่นขออนุมัติ 3 ลำดับขั้น (ที่ปรึกษา → ประจำวิชา → หัวหน้าแผนก) และลงนามอิเล็กทรอนิกส์ก่อนเข้าสอบนำเสนอหัวข้อ
            </p>
          </div>

          <div className="pt-3 border-t border-hairline flex flex-wrap items-center justify-end gap-3">
            {tk1Url && (
              <a
                href={tk1Url}
                download={`TK1_${group?.projectCode || "document"}.pdf`}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary hover:text-ink"
              >
                <Download className="w-3.5 h-3.5" />
                <span>ดาวน์โหลดไฟล์ ทค.1</span>
              </a>
            )}
            <Link
              href="/defense"
              className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
            >
              <span>ไปหน้า ทค.1 &amp; สอบหัวข้อ →</span>
            </Link>
          </div>
        </div>

        {/* TK2 Card */}
        <div className="p-5 rounded-3xl bg-surface border border-hairline shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-primary px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200">
                ทค.2
              </span>
              <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${tk2Badge.cls}`}>
                {tk2Badge.label}
              </span>
            </div>
            <h4 className="text-sm font-bold text-ink">
              แบบรายงานความก้าวหน้าการดำเนินงานโครงงาน ({totalWeeks} สัปดาห์)
            </h4>
            <p className="text-xs text-ink-secondary leading-relaxed">
              ส่งไฟล์ PDF รายสัปดาห์ พร้อมระบบลงนามดิจิทัล 2 ลำดับขั้น (ที่ปรึกษา → ประจำวิชา)
            </p>
          </div>

          <div className="pt-3 border-t border-hairline flex justify-end">
            <Link
              href="/tk2"
              className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
            >
              <span>เปิดหน้าส่งงาน ทค.2 →</span>
            </Link>
          </div>
        </div>

        {/* TK3, TK4, TK5 Upcoming Phase 3 Cards */}
        {upcomingForms.map((f) => (
          <div
            key={f.code}
            className="p-5 rounded-3xl bg-surface border border-hairline shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-ink-secondary px-2.5 py-0.5 rounded-full bg-canvas border border-hairline inline-flex items-center gap-1">
                  <FileText className="w-3 h-3" />
                  <span>{f.code}</span>
                </span>
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-status-neutral-bg text-status-neutral-fg inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  <span>ขั้นที่ 3</span>
                </span>
              </div>
              <h4 className="text-sm font-bold text-ink">{f.title}</h4>
              <p className="text-xs text-ink-secondary leading-relaxed">{f.desc}</p>
            </div>

            <div className="pt-3 border-t border-hairline flex items-center justify-between text-[11px] text-ink-muted">
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-ink-muted" />
                <span>เตรียมเปิดใช้งานในขั้นที่ 3 (สอบจบโครงงาน)</span>
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
