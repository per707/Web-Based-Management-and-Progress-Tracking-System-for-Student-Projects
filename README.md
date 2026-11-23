# ระบบบริหารจัดการวิชาโครงการ (Student Project Management System)

ระบบบริหารจัดการวิชาโครงการสำหรับนักศึกษาและอาจารย์ เพื่อเปลี่ยนผ่านกระบวนการเดินเอกสารโครงการแบบกระดาษ (Paper-based) สู่ระบบดิจิทัลแบบครบวงจร (Digital Workflow)

---

## ✨ ฟีเจอร์หลัก (Key Features)

- **การจัดกลุ่มและแต่งตั้งที่ปรึกษา (Group & Advisor Lifecycle):** จัดกลุ่ม, เชิญสมาชิก, ยื่นขออาจารย์ที่ปรึกษา และระบบล็อกสมาชิกอัตโนมัติเมื่ออาจารย์ตอบรับ
- **การสอบหัวข้อโครงงาน (Topic Defense Gate):** ยื่นขอสอบ, อาจารย์ประจำวิชากำหนดวันสอบ/ห้องสอบ และบันทึกผลสอบเพื่อปลดล็อกการส่งงาน
- **ระบบส่งและตรวจงาน 2 ระดับ (Two-Tier Review Loop):**
  - **ด่านที่ 1:** อาจารย์ที่ปรึกษาตรวจกลั่นกรองเฉพาะกลุ่มที่ดูแล (พร้อมระบบถอนผลการตรวจ Undo Retraction)
  - **ด่านที่ 2:** อาจารย์ประจำวิชาอนุมัติผ่านสมบูรณ์ ปลดล็อกบทถัดไปให้อัตโนมัติ
- **รายงานความก้าวหน้ารายสัปดาห์ (แบบ ทค.2):** ระบบส่งงาน 18 สัปดาห์ พร้อมการตรวจสอบช่วงเวลาเปิด-ปิดรับงานอัตโนมัติ และระบบขยายเวลาส่ง
- **ระบบดูตัวอย่างเอกสารในตัว (Inline Document Preview):** เปิดดูตัวอย่างไฟล์ PDF ผ่านเบราว์เซอร์ได้ทันทีโดยไม่ต้องดาวน์โหลดลงเครื่อง
- **คลังโครงงาน (Project Directory):** ค้นหาโครงงานด้วยภาษาไทย Unicode NFC, ค้นหาด้วยรหัสนักศึกษา, ตัวกรองอาจารย์ที่ปรึกษา, และจำสถานะการค้นหาผ่าน URL Query Parameters
- **ความปลอดภัยระดับองค์กร (Enterprise Hardening):** 
  - จัดเก็บไฟล์เอกสารบน Supabase Cloud Storage (Private Bucket)
  - ให้บริการไฟล์ผ่าน Protected Route Handler ตรวจสิทธิ์ 3 ชั้น พร้อมป้องกัน Directory Traversal
  - ตรวจสอบไบนารี Magic Bytes ป้องกัน MIME Spoofing
  - Database Transactions ป้องกัน Race Condition
  - เปิดใช้งาน Row Level Security (RLS) ครบทุกตาราง

---

## 🛠️ เทคโนโลยีที่ใช้ (Tech Stack)

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Lucide Icons
- **Backend:** Next.js Server Actions, Route Handlers
- **Database & Storage:** 
  - Prisma ORM 6
  - **Supabase PostgreSQL** (เชื่อมต่อผ่าน PgBouncer Pooler พอร์ต 6543)
  - **Supabase Cloud Storage** (Private Bucket: `submissions`)
- **Security:** Row Level Security (RLS), Role-Based Access Control (RBAC), Magic Bytes Validation, Path Traversal Defense

---

## 🚀 การติดตั้งและใช้งาน (Getting Started)

ระบบแยกสภาพแวดล้อมออกเป็น **Local Development (Docker PostgreSQL + Local Disk Storage)** เพื่อความรวดเร็วขณะพัฒนา และ **Production (Supabase PostgreSQL + Supabase Storage)** เพื่อความปลอดภัยและปรับขนาดได้จริง

### 1. การรันบนเครื่องเพื่อพัฒนา (Local Development)

1. **ติดตั้ง Dependencies:**
   ```bash
   npm install
   ```

2. **ตั้งค่าไฟล์ `.env` จาก `.env.example` (ใช้ Local PostgreSQL พอร์ต `5433` และ Local Storage เพื่อไม่ให้ชนกับ PostgreSQL เดิมบนพอร์ต `5432`):**
   ```env
   DATABASE_URL="postgresql://postgres:postgres@localhost:5433/spms_dev"
   DIRECT_URL="postgresql://postgres:postgres@localhost:5433/spms_dev"
   STORAGE_DRIVER="local"
   AUTH_SECRET="your-64-character-hex-secret"
   ENABLE_DEMO_AUTH="true"
   ```

3. **เปิดฐานข้อมูล Local PostgreSQL ด้วย Docker:**
   ```bash
   npm run db:up
   ```

4. **ซิงก์โครงสร้างฐานข้อมูล และสร้างข้อมูลตัวอย่าง (Seeding):**
   ```bash
   npx prisma db push
   npm run seed
   ```

5. **เริ่มรันเซิร์ฟเวอร์ Development (เปิดใช้ Turbopack):**
   ```bash
   npm run dev
   ```
   เปิดเบราว์เซอร์ไปที่ [http://localhost:3000](http://localhost:3000)

### 2. การสลับขึ้นใช้งานจริงบน Supabase (Production Deployment)

1. คัดลอกค่า `DATABASE_URL` (พอร์ต `6543` + `?pgbouncer=true`), `DIRECT_URL` (พอร์ต `5432`) และคีย์ Supabase จาก `.env.supabase.local` (หรือหน้า Project Settings ของ Supabase) ไปใส่ใน `.env` หรือ Environment Variables ของแพลตฟอร์ม Deploy (เช่น Vercel)
2. ตั้งค่า `STORAGE_DRIVER="supabase"` และตั้งค่า `ENABLE_DEMO_AUTH="false"` เพื่อปิดปุ่ม 1-Click Demo Login และเมนูสลับบทบาทในระบบจริง
3. ซิงก์ Schema และเปิดใช้ Row Level Security (RLS) บน Supabase:
   ```bash
   npx prisma db push
   npx tsx prisma/enable-rls.ts
   ```

---

## 📚 เอกสารอ้างอิงของระบบ (Documentation)

* **[Rule.main.md](Rule.main.md):** เอกสารข้อกำหนดสถาปัตยกรรม กฎเหล็ก เมทริกซ์สิทธิ์ 4 บทบาท และ Workflows หลัก
* **[docs/ROADMAP.md](docs/ROADMAP.md):** แผนขั้นตอนการพัฒนาระบบ จัดเรียงตามลำดับความสำคัญ (Phase 1–5)
* **[docs/ISSUES_AND_LIMITATIONS.md](docs/ISSUES_AND_LIMITATIONS.md):** ปัญหา ข้อจำกัดทางเทคนิค จุดอ่อนที่ต้องระวัง และสิ่งที่ต้องปรับปรุงก่อนขึ้น Production
* **[docs/CHANGELOG.md](docs/CHANGELOG.md):** ประวัติการพัฒนา การอัปเดตเวอร์ชัน และบันทึกการแก้บั๊กในอดีต
* **[DEPLOYMENT.md](DEPLOYMENT.md):** คู่มือการเตรียมความพร้อมและการติดตั้งระบบสู่สภาพแวดล้อมจริง (Production Setup)
