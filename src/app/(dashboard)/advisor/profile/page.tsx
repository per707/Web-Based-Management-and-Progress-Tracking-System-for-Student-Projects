import { getCurrentUser } from "@/lib/auth";
import { updateAdvisorProfileAction } from "@/actions/profileActions";
import { UserCheck, Sparkles, Save, Info } from "lucide-react";

export default async function AdvisorProfilePage() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADVISOR") {
    return <div className="p-8 text-center text-slate-500">เฉพาะอาจารย์ผู้เชี่ยวชาญเท่านั้น</div>;
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-purple-600" />
          <span className="text-xs font-bold text-purple-700 uppercase tracking-wider">
            โปรไฟล์ผู้เชี่ยวชาญ (Specialist Profile)
          </span>
        </div>
        <h2 className="text-2xl font-black text-slate-800 tracking-tight mt-0.5">
          จัดการข้อมูลความเชี่ยวชาญของท่าน
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          ข้อมูลนี้จะแสดงให้นักศึกษาเห็นในหน้าร้องขออาจารย์ที่ปรึกษา เพื่อให้นักศึกษาเลือกที่ปรึกษาที่เหมาะสมกับหัวข้อโครงงาน
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
        <form
          action={async (fd) => {
            "use server";
            await updateAdvisorProfileAction(fd);
          }}
          className="space-y-4 text-xs"
        >
          <div>
            <label className="block font-bold text-slate-700 mb-1">ชื่อ-นามสกุล:</label>
            <input
              type="text"
              disabled
              value={user.name}
              className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-500 font-semibold"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              สาขาที่ชำนาญ / ความเชี่ยวชาญเฉพาะทาง (Keywords):
            </label>
            <input
              type="text"
              name="expertise"
              defaultValue={user.expertise || ""}
              placeholder="เช่น Internet of Things (IoT), Cloud, Deep Learning, Security"
              className="w-full p-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500 font-medium"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              ระบุเทคโนโลยี อุปกรณ์ หรือสาขาที่ท่านยินดีให้คำปรึกษา เช่น:
            </p>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {[
                "IoT & Embedded Systems",
                "Web & Cloud Applications",
                "Mobile Development",
                "AI & Machine Learning",
                "Computer Vision",
                "Cybersecurity & Networks",
              ].map((tag) => (
                <span
                  key={tag}
                  className="text-[10px] px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-100 font-medium"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              รายละเอียดหัวข้อที่สนใจ / แนวทางการรับเป็นที่ปรึกษา:
            </label>
            <textarea
              name="bio"
              rows={4}
              defaultValue={user.bio || ""}
              placeholder="ระบุข้อกำหนด เช่น รับโครงงานด้านอุปกรณ์อัจฉริยะ, เน้นการประยุกต์ใช้งานจริง และสามารถวางลิงก์ผลงาน https://... ได้"
              className="w-full p-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              * สามารถวางลิงก์ผลงาน / Portfolio / GitHub (เช่น https://...) ในช่องนี้ได้ ระบบจะแสดงเป็นลิงก์คลิกได้ให้นักศึกษาเห็นอัตโนมัติ
            </p>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl font-bold text-white bg-purple-600 hover:bg-purple-700 flex items-center gap-2 shadow-sm transition"
            >
              <Save className="w-4 h-4" />
              <span>บันทึกข้อมูลโปรไฟล์</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

