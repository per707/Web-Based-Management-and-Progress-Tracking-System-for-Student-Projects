# ระบบบริหารจัดการวิชาโครงการ (Student Project Management System)

ระบบบริหารจัดการวิชาโครงการสำหรับนักศึกษาและอาจารย์ เพื่อเปลี่ยนผ่านกระบวนการเดินเอกสารโครงการแบบกระดาษ (Paper-based) สู่ระบบดิจิทัลแบบครบวงจร (Digital Workflow)

## ✨ ฟีเจอร์หลัก (Key Features)

- **การจับกลุ่มและอาจารย์ที่ปรึกษา (Group & Advisor Lifecycle):** จัดกลุ่ม, เชิญสมาชิก, ยื่นขออาจารย์ที่ปรึกษา และระบบล็อกสมาชิกอัตโนมัติเมื่ออาจารย์ตอบรับ
- **การสอบหัวข้อโครงงาน (Topic Defense Gate):** ยื่นขอสอบ, อาจารย์ประจำวิชากำหนดวันสอบ/ห้องสอบ และบันทึกผลสอบ
- **ระบบส่งและตรวจงาน 2 ด่าน (Two-Tier Review Loop):**
  - **ด่านที่ 1:** อาจารย์ที่ปรึกษาตรวจกลั่นกรอง (พร้อมระบบถอนผลการตรวจ Undo Retraction)
  - **ด่านที่ 2:** อาจารย์ประจำวิชาอนุมัติผ่านสมบูรณ์ ปลดล็อกบทถัดไป
- **รายงานความก้าวหน้ารายสัปดาห์ (แบบ ทค.2):** ระบบส่งงาน 18 สัปดาห์ พร้อมการตรวจสอบช่วงเวลาเปิด-ปิดรับงานอัตโนมัติ
- **ระบบดูตัวอย่างเอกสารในตัว (Inline Document Preview):** เปิดดูไฟล์ PDF และ DOCX ผ่านเบราว์เซอร์ได้ทันทีโดยไม่ต้องดาวน์โหลดลงเครื่อง
- **คลังโครงงาน (Project Directory):** ค้นหาโครงงานด้วยระบบภาษาไทย Unicode NFC, ตัวกรองอาจารย์ที่ปรึกษา และจำสถานะผ่าน URL Query String
- **ความปลอดภัยระดับสูง (Enterprise Hardening):** Private File Storage (`uploads/`), Route Handler ตรวจสิทธิ์ 3 ชั้น, ป้องกัน Directory Traversal, ตรวจสอบ Magic Bytes ป้องกัน MIME Spoofing, และ Database Transactions ป้องกัน Race Condition

## 🛠️ เทคโนโลยีที่ใช้ (Tech Stack)

- **Frontend:** Next.js 15 (App Router), React 18, TypeScript, Tailwind CSS, Lucide Icons
- **Backend:** Next.js Server Actions, Route Handlers
- **Database:** Prisma ORM, SQLite (พร้อมสถาปัตยกรรมสำหรับ PostgreSQL / Supabase)
- **Security:** Private Storage, Path Traversal Guard, Binary Magic Bytes Validation, Role-Based Access Control (RBAC)

## 🚀 การติดตั้งและใช้งาน (Getting Started)

1. **ติดตั้ง Dependencies:**
   ```bash
   npm install
   ```

2. **เตรียมฐานข้อมูลและ Migration:**
   ```bash
   npx prisma db push
   npx prisma generate
   ```

3. **รันข้อมูลตัวอย่าง (Seeding):**
   ```bash
   npm run seed
   ```

4. **เริ่มรันเซิร์ฟเวอร์ Development:**
   ```bash
   npm run dev
   ```
   เปิดเบราว์เซอร์ไปที่ [http://localhost:3000](http://localhost:3000)

