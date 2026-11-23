# บันทึกประวัติการพัฒนาและแก้ไขบั๊ก (Project Changelog & Bug Vectors)
## ระบบบริหารจัดการวิชาโครงการ (Student Project Management System)

เอกสารฉบับนี้รวบรวมประวัติการพัฒนา การแก้ไขจุดอ่อน และการป้องกันบั๊กในอดีต เพื่อใช้อ้างอิงย้อนหลังโดยไม่รบกวนบริบทหลักใน `Rule.main.md`

---

## 📌 เวอร์ชัน 2.5.0 (เฟส 1.5 + ทค.1: 21 พฤศจิกายน 2569)
- **Phase 1.5 Cleanup + ระบบอนุมัติ ทค.1 ครบ 3 ผู้อนุมัติ (Advisor ➔ Instructor ➔ Dept Head) & 2-Mode Topic Defense:**
  - **ทค.1 Three-Approver Gate (`prisma/schema.prisma`, `src/actions/groupAndDefenseActions.ts`, `src/components/DefenseClientView.tsx`):**
    - เพิ่มฟิลด์ติดตามคำร้อง ทค.1 บน `TopicDefense` (`tk1Status`, `tk1FileUrl`, `tk1FileName`, `tk1Note`, `tk1SubmittedAt`, `tk1Instructor*`, `tk1DeptHead*`, `attemptNumber`, ค่าเริ่มต้น `status = "WAITING_TK1"`)
    - การกดตอบรับกลุ่มของอาจารย์ที่ปรึกษา (`advisorRespondAction`) นับเป็นการผ่านด่านที่ 1/3 อัตโนมัติ จากนั้นนักศึกษายื่นแบบ ทค.1 (`studentSubmitTk1Action`) ให้อาจารย์ประจำวิชาพิจารณา (2/3) และหัวหน้าแผนกอนุมัติ (3/3)
    - รองรับกรณีอาจารย์ประจำวิชาดำรงตำแหน่งหัวหน้าแผนกพร้อมกัน ด้วยปุ่มลงนาม 2 ตำแหน่งในคลิกเดียว (`APPROVE_BOTH` ใน `instructorReviewTk1Action`) เฉพาะหัวหน้าแผนกที่เป็นผู้สอน Track นั้น
    - เพิ่มหน้าคิวอนุมัติระดับหัวหน้าแผนก (`/dept-head/approvals`: `src/app/(dashboard)/dept-head/approvals/page.tsx`, `src/components/DeptHeadApprovalsClient.tsx`) แยกแท็บ "รออนุมัติ" และ "ประวัติการพิจารณา"
  - **2-Mode Topic Defense & Retry Flow (`src/components/DefenseClientView.tsx`, `src/app/(dashboard)/defense/page.tsx`):**
    - ล็อกขั้นตอนสอบหัวข้อจนกว่า `tk1Status === "APPROVED"` แล้วแยกแสดงผลตาม Track (`INSTRUCTOR_FIRST` รออาจารย์ประจำวิชาจัดตารางรอบแรกพร้อมตัวเลือกมอบหมายผู้เชี่ยวชาญ / `STUDENT_BOOKING` ให้นักศึกษาเชิญผู้เชี่ยวชาญและเสนอวันสอบเอง)
    - เพิ่มผลการตัดสินสถานะ `MISSED` (สอบไม่ทัน / ขาดสอบ) คู่กับ `REVISION_REQUIRED` เพื่อปลดล็อกสิทธิ์นัดสอบรอบใหม่ด้วยตนเองแม้อยู่ในสาย `INSTRUCTOR_FIRST`
    - เพิ่มกล่องงานสำหรับอาจารย์ที่ปรึกษารับรองการแก้ไขตามเงื่อนไข (`advisorConditionalGroups`) บนหน้า `/defense`
  - **Protected Upload Storage & RBAC (`src/lib/fileStorage.ts`, `src/app/api/files/[filename]/route.ts`):**
    - รวมศูนย์การอัปโหลดแบบ ทค.1, สไลด์ขอสอบ (รองรับ `.pptx`), และไฟล์แก้เงื่อนไขผ่าน `saveProtectedUpload` และตรวจสิทธิ์การเข้าถึงระดับกลุ่ม/ที่ปรึกษา/ผู้เชี่ยวชาญ/อาจารย์ประจำวิชา/หัวหน้าแผนก บน `/api/files/[filename]`
  - **Sidebar Badges, Navigation & Dynamic 15/18 Weeks UI Cleanup:**
    - ปรับ `src/app/(dashboard)/layout.tsx` และ `src/components/Sidebar.tsx` ให้แสดงเมนูและ Live Badges ครบทุกบทบาท (เพิ่มเมนู `/defense` ในกลุ่ม Advisor, เมนูอิสระ `/dept-head/approvals` สำหรับหัวหน้าแผนก, แก้ลิงก์ย่อ `/appendix/AP1` และแสดงจำนวนสัปดาห์ตาม Track จริง)
    - แก้จุดที่เคยแสดงเลข "18 สัปดาห์" แบบตายตัวใน `GroupProjectArchiveView.tsx`, `ProjectsDirectoryClientView.tsx` (พร้อม Filter ตามระดับ/สาขา), `dashboard/page.tsx`, `DefenseClientView.tsx`, และ `tk-forms/page.tsx`
  - **Updated Realistic Seed (`prisma/seed.ts`):**
    - อัปเดตชุดข้อมูลทดสอบเป็น 4 กลุ่มตัวอย่าง (`PRJ-2569-001` ผ่านสอบแล้ว, `PRJ-2569-002` ข้ามสาขา ปวส. รอ `inst_prog` พิจารณา ทค.1 เพื่อทดสอบ 2-in-1, `PRJ-2569-003` รอที่ปรึกษา, และ `PRJ-2569-004` ผ่านประจำวิชาแล้วรอคิวหัวหน้าแผนกเพื่อแสดง Live Badge ที่ `/dept-head/approvals`)
  - **Login & Next.js Data Cache Hardening (`src/app/login/page.tsx`, `src/components/LoginFormClient.tsx`, `src/actions/authActions.ts`, `src/lib/auth.ts`, `src/lib/masterData.ts`, `src/components/Header.tsx`):**
    - แก้ปัญหา `unstable_cache` ใน `getDemoUsers()` และ `getCachedTaskCategories()` ค้าง `user.id` / `task.id` เก่าหลังรัน `npm run seed` โดยปิด cache ในโหมด development (`NODE_ENV !== "production"`) และเพิ่ม `export const dynamic = "force-dynamic"` บน `/login`
    - แยก `LoginFormClient.tsx` เพื่อแสดงข้อความแจ้งเตือน Error ชัดเจน, ลบค่าเริ่มต้นเก่า `65010001` ที่ไม่มีในระบบแล้ว, รองรับการล็อกอินด้วยทั้ง `username` และ `studentCode` (`.trim()`), และจัดกลุ่มปุ่ม 1-Click Login ครบ 17 บัญชีโดยส่ง `username` แทน `cuid`
    - เพิ่มตัวแปร `ENABLE_DEMO_AUTH` (ค่าเริ่มต้น `"true"` ใน dev, ตั้งเป็น `"false"` บน production เพื่อปิด 1-Click Demo Login และเมนูสลับบทบาททั้งฝั่ง UI และ Server Action) และปรับการตั้งค่า `secure` cookie ให้รองรับ `http://localhost` / `127.0.0.1` ขณะทดสอบ build จริง
  - **Student Dashboard & Sidebar Progressive Locking Upgrade (`src/app/(dashboard)/dashboard/page.tsx`, `src/components/Sidebar.tsx`, `src/lib/auth.ts`):**
    - เพิ่มการ์ด **4-Step ทค.1 & Topic Defense Tracker** บนแดชบอร์ดนักศึกษา (1/3 ที่ปรึกษา ➔ 2/3 ประจำวิชา ➔ 3/3 หัวหน้าแผนก ➔ 4. สอบนำเสนอหัวข้อ) พร้อมแถบแจ้งเตือนเหตุผลส่งกลับแก้ไข/เงื่อนไข/ตารางสอบ
    - เพิ่มแถว `"แบบ ทค.1: แบบเสนอหัวข้อโครงงาน & การสอบนำเสนอหัวข้อ"` เป็นแถวแรกในตาราง `DOCUMENTS & SUBMISSIONS` และล็อกปุ่มอัปโหลดของแถว `ทค.2` และป้ายสถานะ `บทที่ 1–5` จนกว่าจะสอบหัวข้อผ่าน (`PASSED`)
    - ปรับการคำนวณ `% ความคืบหน้ารวม` ให้สะท้อนทุกด่านย่อยของ ทค.1, ปรับปุ่มหลักบน Hero Banner ตามงานถัดไปจริง, แก้ป้ายสีในกล่อง `ข้อเสนอแนะล่าสุด` พร้อมดึงคอมเมนต์จาก ทค.1/ผลสอบหัวข้อมาแสดง, อ้างอิงวันครบกำหนด `WeeklyTk2Schedule` จริงในกล่อง `Deadlines`, แสดงรายชื่ออาจารย์ทั้ง 3 ฝ่ายและสมาชิกทุกคนพร้อมสาขาในกล่อง `Team`, และแจ้งเตือนคำเชิญเข้ากลุ่มที่รอตอบรับ (`PENDING`)
    - ปรับ Sidebar ของนักศึกษาให้พับเก็บหมวด `ขั้นตอนที่ 2–4` อัตโนมัติพร้อมแสดงไอคอน `🔒` ที่หัวหมวดและเมนู `/tk2` เมื่อยังไม่ผ่านการสอบหัวข้อ (Progressive Disclosure)
    - บังคับกรอกชื่อโครงงานครบทั้งภาษาไทยและภาษาอังกฤษ (`titleTh` & `titleEn`) ตอนสร้างและแก้ไขกลุ่ม พร้อมเปิดให้นักศึกษาแก้ไขชื่อโครงงานได้ทั้งบนหน้า `/group` และ `/defense` จนกว่าจะสอบผ่าน ทค.1 สมบูรณ์ (`topicDefense.status === "PASSED"`) เพื่อรองรับการปรับชื่อตามคำแนะนำของอาจารย์ที่ปรึกษา/ประจำวิชา/หัวหน้าแผนก/กรรมการสอบหัวข้อ
    - เปลี่ยนส่วนเลือกอาจารย์ที่ปรึกษาในหน้า `/group` (`src/components/GroupClientView.tsx`) จากรายการแคบในคอลัมน์ขวา เป็นปุ่มเปิด **หน้าต่างลอยทำเนียบและโปรไฟล์อาจารย์ที่ปรึกษา (Floating Advisor Directory & Profile Modal)** พร้อมช่องค้นหา ตัวกรอง Tag ความเชี่ยวชาญ รายละเอียดแนวทางรับนักศึกษา (`bio` รองรับการคลิกลิงก์ผลงาน `https://...` อัตโนมัติ) และรายชื่อโครงงานที่อาจารย์กำลังดูแลอยู่
  - **System-Wide Dashboard & Admin Governance Upgrade (`src/app/(dashboard)/dashboard/page.tsx`, `src/app/(dashboard)/admin/*`, `src/actions/adminUserActions.ts`, `src/app/(dashboard)/exam-schedule/page.tsx`):**
    - **Advisor Dashboard & `/defense` + `/advisor/requests`:** เพิ่มการ์ด KPI แจ้งเตือนคำเชิญผู้เชี่ยวชาญและงานแก้เงื่อนไขสอบหัวข้อ, รวมตารางนัดสอบทั้งกลุ่มที่เป็นที่ปรึกษาและกลุ่มที่เป็นผู้เชี่ยวชาญ, เพิ่มตารางรวมนัดหมายสอบหัวข้อของอาจารย์บน `/defense` (`SECTION A3`) และบน `/exam-schedule`, และแสดงสถานะ ทค.1 แบบละเอียดพร้อมป้ายระดับชั้น/สาขา
    - **Instructor & Department Head Dashboard:** เพิ่มแถบ **`ศูนย์กำกับดูแลระดับหัวหน้าแผนกวิชา (Department Head Executive Bar)`** แสดงคิวลงนาม ทค.1 (ด่าน 3/3) และสรุปทั้ง 5 สาขาให้แก่ผู้ที่มี `isDepartmentHead = true` ทุกบทบาท พร้อมแยกตัวเลข KPI ของอาจารย์ประจำวิชา (`รอตรวจ ทค.1 ด่าน 2/3` vs `ผ่าน ทค.1 รอจัดสอบ/ลงผล`) และไปป์ไลน์ 5 ระยะเฉพาะสาขาที่รับผิดชอบ
    - **Admin Dashboard, `/admin/students`, `/admin/teachers`:** แสดงโครงสร้างทั้ง 5 สาขา (`CourseTracks`) และสถานะ Database/Storage Driver ตามจริง, เพิ่มตัวเลือกระดับชั้น (`PVC` 18w / `PVS` 15w) และสาขางานในหน้าจัดการนักศึกษา, และเพิ่มระบบตั้งค่าอาจารย์ประจำวิชา/โหมดนัดสอบของทั้ง 5 สาขา รวมถึงปุ่มสลับตั้ง/ถอนตำแหน่งหัวหน้าแผนกวิชา (`toggleDepartmentHeadAction`, `updateCourseTrackConfigAction`)
    - **Anti-Spam Notifications & Expert Lock (`src/actions/groupAndDefenseActions.ts`, `src/components/DefenseClientView.tsx`):** ล็อกปุ่มเปลี่ยนอาจารย์ผู้เชี่ยวชาญทันทีที่ยื่นคำร้องขอนัดสอบต่ออาจารย์ประจำวิชา (`INSTRUCTOR_REQUESTED`) และเพิ่มระบบ `upsertUnreadNotification` ป้องกันการสร้างแจ้งเตือนซ้ำเมื่อนักศึกษากดแก้ไขข้อมูลคำร้องต่อเนื่อง

---

## 📌 เวอร์ชัน 2.4.0 (เฟส 1: 21 พฤศจิกายน 2569)
- **Foundation Phase 1: ปวช. (18 สัปดาห์) / ปวส. (15 สัปดาห์ x 4 สาขา), Multi-Role และกฎบุคลากร:**
  - **Multi-Term & Multi-Track Database Architecture (`prisma/schema.prisma`):**
    - แทนที่ `SemesterConfig` ด้วย `AcademicTerm` (รองรับการเก็บข้อมูลข้ามปีการศึกษา) และ `CourseTrack` (แยก ปวช. 18 สัปดาห์ 1 Track + ปวส. 15 สัปดาห์ 4 สาขางาน: โปรแกรมเมอร์, เครือข่าย, เกมและแอนิเมชัน, เทคโนโลยีคอมพิวเตอร์ พร้อมผูกอาจารย์ประจำวิชาและโหมดนัดสอบแยกตามสาขา)
    - ผูก `WeeklyTk2Schedule` กับ `trackId` (`@@unique([trackId, weekNumber])`) และผูก `ProjectGroup` กับ `termId` / `trackId`
    - เพิ่มฟิลด์ `isDepartmentHead`, `isAdmin`, `programLevel`, `majorCode` บน `User` รองรับการถือหลายตำแหน่งพร้อมกันอย่างยืดหยุ่น
  - **Strict Personnel & Group Rules Enforcement (`src/lib/permissions.ts`, `src/lib/academic.ts`, `src/actions/*`):**
    - ห้ามอาจารย์ประจำวิชา (ทุกสาขาทั้ง ปวช. และ ปวส.) เป็นที่ปรึกษาหรือผู้เชี่ยวชาญร่วมสอบ (`getEligibleAdvisorsAndExperts`, `getActiveTermInstructorIds`)
    - การเชิญสมาชิกเข้ากลุ่มบังคับอยู่ระดับชั้นเดียวกัน (ปวช. กับ ปวช., ปวส. กับ ปวส.) แต่จับกลุ่มข้ามสาขาในระดับเดียวกันได้โดยไม่จำกัดจำนวนสมาชิก และยึด Track ตามหัวหน้ากลุ่ม
    - กรองคิวตรวจ Tier 2, ตารางสอบ, และหน้าจัดการกำหนดการ ทค.2 ให้อาจารย์ประจำวิชาเห็นเฉพาะสาขางานที่ตนเองรับผิดชอบ (และปรับ `/tk2` และแดชบอร์ดให้แสดง 15 หรือ 18 สัปดาห์ตามกลุ่มจริง)
  - **17-Account Realistic Seed (`prisma/seed.ts`, `prisma/seed-clean.ts`):**
    - อัปเดตชุดบัญชีทดสอบ 17 บัญชี (1 Admin, 5 Instructors โดย `inst_prog` ควบหัวหน้าแผนก, 3 Advisors/Experts, 8 Students ครบทุกระดับและสาขา) และกลุ่มตัวอย่างข้ามสาขา

---

## 📌 เวอร์ชัน 2.3.7 (20 พฤศจิกายน 2569)
- **Interactive 3-Party Topic Defense Pipeline & Scheduling Engine (`/defense`):**
  - **เปลี่ยนระบบการสอบจาก Text ประกาศ เป็น Functional Workflow เต็มรูปแบบ:**
    - แยกบทบาทและการทำงานของการสอบ (`/defense`) ออกจากกระดานประกาศทั่วไป (`/announcements`) อย่างเด็ดขาด
  - **ขั้นตอนที่ 1: การเชิญอาจารย์ผู้เชี่ยวชาญ (Expert Teacher Invitation):**
    - นักศึกษาต้องส่งคำเชิญอาจารย์ผู้เชี่ยวชาญ 1 ท่าน (ตัดชื่ออาจารย์ที่ปรึกษาของตนเองออก ป้องกันเลือกซ้ำ)
    - ต้องระบุรายละเอียดคำเชิญ ความสอดคล้องกับหัวข้อ และช่วงเวลาที่สะดวก
    - อาจารย์ผู้เชี่ยวชาญเห็นกล่องคำเชิญในหน้าตนเอง และสามารถกด "ยอมรับคำเชิญ" หรือ "ปฏิเสธ (ติดภารกิจ)"
  - **ขั้นตอนที่ 2: ปลดล็อกการยื่นขอนัดสอบถึงอาจารย์ประจำวิชา (Instructor Defense Request):**
    - ป้องกันการกดยื่นมั่วด้วย Condition Gate: ระบบจะปลดล็อกให้ยื่นขอได้เฉพาะเมื่ออาจารย์ผู้เชี่ยวชาญกด "ตอบรับแล้ว" เท่านั้น
    - นักศึกษากรอกวันเวลาที่เสนอ, ห้องสอบ/ลิงก์, รายละเอียดการประสานงาน และแนบไฟล์ ทค.1 ร่าง / สไลด์
  - **ขั้นตอนที่ 3: อาจารย์ประจำวิชากำหนดและปรับเปลี่ยนเวลาสอบได้ตลอดเวลา:**
    - อาจารย์ประจำวิชาเห็นข้อมูลครบถ้วน: ชื่อกลุ่ม, อาจารย์ที่ปรึกษา, และอาจารย์ผู้เชี่ยวชาญที่ตอบรับแล้ว
    - อาจารย์สามารถกดยืนยันตามเวลาที่ขอ หรือคลิกปุ่ม `[ ✏️ ปรับเปลี่ยนเวลา / ห้องสอบ ]` เพื่อเคาะเวลาที่สะดวกได้ทันที
    - มีระบบส่งแจ้งเตือน (Notifications) อัตโนมัติไปยังนักศึกษา, อาจารย์ที่ปรึกษา, และอาจารย์ผู้เชี่ยวชาญ
  - **ขั้นตอนที่ 4: การลงมติผลสอบ 3 สถานะ & รองรับการสอบแก้ตัว:**
    - *ผ่านสมบูรณ์ (`PASSED`):* ปลดล็อกเล่มบทที่ 1 และรายงาน ทค.2 (18 สัปดาห์)
    - *ผ่านแบบมีเงื่อนไข (`CONDITIONAL_PASSED`):* ไม่ต้องสอบใหม่! มีฟอร์มให้นักศึกษาส่งไฟล์ ทค.1 ฉบับปรับปรุงตามเงื่อนไข ให้อาจารย์ที่ปรึกษา/ประจำวิชากดยืนยันผ่านเงื่อนไข
    - *สอบไม่ผ่าน / ให้สอบแก้ตัว (`REVISION_REQUIRED`):* ระบบเปิดให้ยื่นขอนัดสอบรอบใหม่ และสามารถเลือกเชิญอาจารย์ผู้เชี่ยวชาญท่านใหม่หรือท่านเดิมได้
  - **Full Database Sync & Production Verification:** ผ่านการ Sync ฐานข้อมูล Supabase (`prisma db push`), Typecheck (`tsc --noEmit`), และ Build 100% (20/20 หน้า)

---

## 📌 เวอร์ชัน 2.3.6 (20 พฤศจิกายน 2569)
- **Student Dashboard Redesign: Executive Cockpit & Unified Document Submission (`src/app/(dashboard)/dashboard/page.tsx`):**
  - **Dark Navy Project Identity Hero Banner:**
    - แสดงรหัสโครงงาน, ภาคเรียน, ป้ายสถานะภาพรวมขวาบน (`✓ ผ่านการสอบหัวข้อแล้ว • อยู่ระหว่างพิจารณา ทค.2 (Tier 2)`)
    - แสดงชื่อโครงงานภาษาไทยและภาษาอังกฤษ ชัดเจน โดดเด่น
    - ด้านล่างระบุชื่ออาจารย์ที่ปรึกษา และรายชื่อสมาชิกในกลุ่ม
    - เพิ่มปุ่ม Action ด้านขวา: `[+ ส่งความก้าวหน้า / อัปโหลดงาน]` และ `[ดูรายงานทั้งหมด]`
  - **Three Executive KPI Metric Cards:**
    - *ความคืบหน้ารวม:* วงแหวน Circular Donut SVG แสดงเปอร์เซ็นต์ (เช่น 40%), ระบุจำนวนขั้นตอนหลักที่ผ่าน และข้อความอธิบาย
    - *ความก้าวหน้าเล่ม 5 บท:* แสดงจำนวนบทที่ผ่าน (เช่น 0 / 5 บท), สถานะบทปัจจุบัน/บทที่ล็อก, ลิงก์ดูเอกสาร
    - *รายงาน ทค.2 (18 สัปดาห์):* แสดงสัปดาห์ปัจจุบัน (สัปดาห์ที่ 5 / 18) พร้อม **Mini 18-Week Dot Matrix** (จุดสถานะ 18 สัปดาห์: สีเขียว=ผ่าน, สีส้ม=รอตรวจ/ถึงกำหนดส่ง, สีเทา=ยังไม่ถึงรอบ), สรุปจำนวนส่งแล้ว/รอตรวจ และปุ่มส่งงานประจำสัปดาห์
  - **Unified Document Submission Hub (Left Column - 8 Cols):**
    - รวมศูนย์เอกสารสำคัญ (DOCUMENTS & SUBMISSIONS) ประกอบด้วย เล่มรายงาน บทที่ 1–5 และแทรก ทค.2 สัปดาห์ปัจจุบันไว้ในลำดับงานที่กำลังดำเนินการ
    - แต่ละแถวแสดงชื่อเอกสาร, ป้ายสถานะระบุ Tier การตรวจ, วันที่อัปโหลด/กำหนดส่ง, และปุ่ม Action (`[📥 อัปโหลดเอกสาร]` หรือ `[ดูประวัติการส่ง]`)
  - **Operations Sidebar Widgets (Right Column - 4 Cols):**
    - *ข้อเสนอแนะล่าสุด (FEEDBACK):* แสดงรูปโปรไฟล์, ชื่อผู้ตรวจ, วันที่, ป้ายผลการตรวจ (เห็นชอบ/ผ่าน), และข้อความเสนอแนะจริงจากอาจารย์
    - *กำหนดการ & เดดไลน์สำคัญ (DEADLINES):* แจ้งเตือนวันครบกำหนดส่งงานพร้อมเตือนนับถอยหลังสีส้ม
    - *ที่ปรึกษา & สมาชิกในกลุ่ม (TEAM & ADVISORS):* รายละเอียดอาจารย์ที่ปรึกษา (พร้อมปุ่มอีเมล) และข้อมูลหัวหน้ากลุ่ม/สมาชิก
  - **Full TypeScript & Build Verification:** ผ่านการตรวจสอบ Typecheck (`tsc --noEmit`) และ Production Build สำเร็จ 100% (20/20 หน้า)

---

## 📌 เวอร์ชัน 2.3.5 (20 พฤศจิกายน 2569)
- **Student Dashboard: Clear Canvas for User Redesign (`src/app/(dashboard)/dashboard/page.tsx`):**
  - ล้างเนื้อหาด้านล่างของหน้าแดชบอร์ดนักศึกษาออกทั้งหมดชั่วคราวตามคำขอของผู้ใช้ เพื่อเตรียมพื้นที่ว่างสำหรับผู้ใช้ออกแบบโครงสร้างใหม่
  - คงเหลือเฉพาะแถบ **Dark Navy Project Identity Hero Banner** ด้านบนสุดตรงตามรูปภาพอ้างอิง:
    - รหัสโครงงาน, ภาคเรียน, สัปดาห์ปัจจุบัน
    - ป้ายสถานะการสอบหัวข้อ (สีเขียว `✓ ผ่านการสอบหัวข้อแล้ว`)
    - ชื่อโครงงานภาษาไทย
    - ชื่ออาจารย์ที่ปรึกษา และรายชื่อสมาชิก
    - ลิงก์ `จัดการกลุ่ม →` และปุ่ม `[ 📤 ตรวจสอบสถานะที่ส่ง ]`

---

## 📌 เวอร์ชัน 2.3.4 (20 พฤศจิกายน 2569)
- **High-End Hybrid Student Cockpit Redesign (`src/app/(dashboard)/dashboard/page.tsx`):**
  - **Dark Navy Project Identity Hero Banner:**
    - เปลี่ยนการ์ดหัวเรื่องเป็น Dark Navy Banner สุดพรีเมียม (`from-[#0c162d] via-[#112247] to-[#0c162d]`) พร้อมแสง Ambient Glow ละมุนตา
    - แสดงรหัสโครงงาน, ภาคเรียน, สัปดาห์เรียน, ป้ายสถานะสอบหัวข้อสีเขียว, ชื่อโครงงานไทย-อังกฤษ, อาจารย์ที่ปรึกษา และรายชื่อสมาชิก
    - เพิ่มปุ่ม Action เด่น `[📤 ส่งความก้าวหน้า / อัปโหลดงาน]` ปรับเปลี่ยนตามบริบทงานปัจจุบัน (Smart Dynamic Context Action)
  - **Three Essential KPI Summary Cards:**
    - *ความคืบหน้ารวม:* แสดงเปอร์เซ็นต์ความก้าวหน้าพร้อม Circular Donut Progress Ring SVG และระบุจำนวนขั้นตอนหลักที่ผ่าน
    - *เล่มรายงาน 5 บท:* แสดงจำนวนบทที่ผ่าน (X/5) พร้อมสถานะบทถัดไป และลิงก์ดูประวัติส่งงาน
    - *รายงาน ทค.2 (18 สัปดาห์):* สรุปสถานะสัปดาห์ปัจจุบัน พร้อมปุ่มลัดส่งงานประจำสัปดาห์
    - ตัดการ์ดสอบหัวข้อที่ 4 ที่ซ้ำซ้อนออกตามข้อตกลง
  - **Upgraded Chapters 1–5 Milestone List (5-Row Layout):**
    - ปรับรูปแบบจาก Grid แคบเป็นลิสต์ 5 แถวเรียงแนวตั้งสวยงาม สะอาดตา แสดงเลขบท, ชื่อบทภาษาไทย, วันที่อัปโหลดล่าสุด, ป้ายสถานะ และปุ่ม Action สำหรับเปิดดู/ส่งงาน
  - **Clean Two-Column Split (8 : 4):**
    - ฝั่งซ้าย: รวมศูนย์ **สถานะการส่งงาน (Submission Status Hub)** พร้อม **Step Indicator (Status Dots)** และรายการ 5 บท
    - ฝั่งขวา (Sidebar Widgets):
      - *กล่องข้อเสนอแนะล่าสุด (FEEDBACK):* ดึงคอมเมนต์ตรวจงานของอาจารย์ขึ้นมาแสดงทันที พร้อมวันที่และชื่อผู้ตรวจ
      - *กล่องกำหนดการและกำหนดส่งถัดไป (DEADLINES):* แจ้งเตือนสัปดาห์ที่ต้องส่ง พร้อมปุ่มกดส่งงานทันที

---

## 📌 เวอร์ชัน 2.3.3 (20 พฤศจิกายน 2569)
- **Submission Status Hub & Modern Step Indicator (`src/app/(dashboard)/dashboard/page.tsx`):**
  - **Unified "สถานะการส่งงาน" (Submission Status Hub):**
    - รวมศูนย์สถานะการส่งงานทั้งแบบฟอร์ม ทค.2 (รายงานความก้าวหน้ารายสัปดาห์) และเล่มรายงาน (บทที่ 1–5) ไว้ในการ์ดหลักใบเดียว
    - ตัดข้อความพรรณนาซ้ำซ้อนและป้ายขั้นตอนที่เกะกะออกทั้งหมด คงเหลือเฉพาะ `เอกสารที่ส่ง: [ชื่อเอกสาร]` และป้ายหัวการ์ด `สถานะการส่งงาน`
  - **Direct Submission Action from Hub:**
    - หากถึงกำหนดส่งงานแล้วยังไม่ได้ส่ง (เช่น ทค.2 สัปดาห์ปัจจุบัน หรือบทถัดไปที่พร้อมส่ง) การ์ดนี้จะทำหน้าที่เป็นจุดส่งงานโดยตรงทันที พร้อมปุ่ม CTA เปิดหน้าส่งเอกสาร
  - **Auto-Pull Overdue / Unreviewed ทค.2:**
    - กรณีอาจารย์ผู้ตรวจยังไม่ได้ตรวจ ทค.2 ของสัปดาห์ก่อนหน้าจนล่วงเลยเวลา/เข้าสู่สัปดาห์ใหม่ ระบบจะดึงงาน ทค.2 สัปดาห์ล่าสุดที่ค้างตรวจขึ้นมาแสดง ระบุสัปดาห์อย่างชัดเจน พร้อมปุ่มลัดสำหรับส่ง ทค.2 ของสัปดาห์ปัจจุบันควบคู่กัน
  - **Modern Sleek Step Indicator (Flexbox Connectors & Status Dots):**
    - ออกแบบ Step Indicator 4 ขั้นตอนใหม่หมดจด ไร้กรอบย่อยซ้อนกล่อง ไม่ใช้เปอร์เซ็นต์แบบ hardcoded
    - ใช้ Flexbox Connectors ปรับยืดหดลื่นไหลตามทุกขนาดหน้าจอ
    - เพิ่มจุดแสดงสถานะ (Status Dots): จุดเขียวเช็คถูกสำหรับขั้นตอนที่ผ่าน, จุดไฟสีฟ้ากระพริบ (Pulsing Beacon) แสดงขั้นตอนที่กำลังตรวจ, และไอคอนเตือนสีส้มเมื่อมีคำสั่งให้ปรับปรุงแก้ไข

---

## 📌 เวอร์ชัน 2.3.2 (20 พฤศจิกายน 2569)
- **Student Dashboard Architecture: Two-Column Mission Control (`src/app/(dashboard)/dashboard/page.tsx`):**
  - **Eliminate Narrow Floating Column:** ขยายเลย์เอาต์จากกรอบแคบ `max-w-4xl` เป็น Full Width Responsive (`space-y-6`) สอดคล้องกับแดชบอร์ดบทบาทอื่นๆ
  - **Integrated Project Context (Sleek & Uncluttered):**
    - แสดงข้อมูลโครงงานครบถ้วน พร้อมระบุสัปดาห์เรียนปัจจุบัน `สัปดาห์ที่ X/18`, อาจารย์ที่ปรึกษา, รายชื่อสมาชิก และสถานะสอบหัวข้อ
    - ลบแถบ Stepper 5 ระยะ (Project Roadmap) ออกทั้งหมดตามความต้องการของผู้ใช้ เพื่อไม่ให้กินพื้นที่และตัดสิ่งที่ไม่จำเป็นออก 100%
  - **Desktop 2-Column Split (8 : 4):**
    - **ฝั่งซ้าย (8 ส่วน) - Primary Workspace (Deep Work):**
      - *The Hero Action Box with Review Progress Stepper:*
        - แสดงภารกิจสำคัญอันดับหนึ่งที่ต้องทำทันที (งานสั่งแก้ด่วน / งานรอตรวจ / ส่งบทถัดไป / เตรียมสอบ)
        - เพิ่ม **Submission Lifecycle Step Indicator (จุดแสดงสถานะการตรวจ 4 จุด)** ฝังในการ์ด Hero:
          - *จุดที่ 1:* ส่งเอกสารแล้ว (เขียว ✓)
          - *จุดที่ 2:* ที่ปรึกษากลั่นกรอง (เขียวผ่าน หรือ ฟ้ากระพริบกำลังตรวจ หรือ ส้มเตือนมีคำสั่งแก้)
          - *จุดที่ 3:* ประจำวิชาอนุมัติ (ฟ้ากระพริบรออนุมัติ หรือ ส้มเตือน หรือ รอขั้นตอน)
          - *จุดที่ 4:* อนุมัติสมบูรณ์ (ปลายทาง)
      - *Chapters 1–5 Milestone Desk:* สรุปความก้าวหน้าเล่ม 5 บทและเข้าถึงแต่ละบทได้ทันที
    - **ฝั่งขวา (4 ส่วน) - Cadence & Operations Sidebar (เน้นเฉพาะชิ้นงานล้วน):**
      - *Weekly TK2 Card:* สถานะ ทค.2 สัปดาห์ปัจจุบัน, แถบวัดความก้าวหน้ารวมทั้งเทอม (X/18 สัปดาห์), และปุ่มเปิดส่งงานประจำสัปดาห์
      - *Pure Task-Focused Zero Clutter:* ลบการ์ดผลสอบหัวข้อ (เนื่องจากระบุชัดเจนที่แถบหัวเรื่องและ Roadmap ด้านบนแล้ว) และลบการ์ดเมนูลัดสำหรับโครงงาน (เนื่องจากมีอยู่ใน Sidebar ครบถ้วนแล้ว) คงเหลือเฉพาะชิ้นงานที่ต้องปฏิบัติจริง 100%

---

## 📌 เวอร์ชัน 2.3.1 (19 พฤศจิกายน 2569)
- **Radical Declutter & "5-Second Action-First Cockpit" for Students (`src/app/(dashboard)/dashboard/page.tsx`):**
  - **Eliminate Visual Pollution & Cognitive Overload:**
    - ลบ Hero Banner สียักษ์, ลบการ์ด KPI 4 ใบย่อย, ลบ Stepper 5 ขั้นตอนที่ซ้ำซ้อน, และลบไซด์บาร์ 3 วิดเจ็ตออกทั้งหมด เพื่อให้นักศึกษาโฟกัสกับเป้าหมายเดียว
  - **The Hero Action Box (One-Thing Focus):**
    - จัดวางกล่องงานตรงหน้าขนาดใหญ่ใบเดียวเด่นที่สุดกลางหน้าจอ:
      - *กรณีมีงานสั่งแก้ (Action Required):* ดึงคอมเมนต์อาจารย์มาแสดงตัวโตๆ พร้อมปุ่ม Action เด่นสีส้ม `[ เปิดหน้าแก้ไขและส่งงานใหม่ → ]`
      - *กรณีรอตรวจ (In Review):* แสดงสถานะรอที่ปรึกษา (Tier 1) หรือรอประจำวิชา (Tier 2) พร้อมปุ่มเปิดดูเอกสาร
      - *กรณีรอส่งบทถัดไป:* ชี้เป้าบทถัดไปที่ปลดล็อก พร้อมปุ่มกดส่งงานทันที
  - **Single-Row Integrated TK2 Ribbon:**
    - แถบสรุป ทค.2 แถวเดียวกะทัดรัด บอกทันทีว่าสัปดาห์นี้ส่งแล้วหรือยัง พร้อมปุ่มกดส่งงานประจำสัปดาห์
  - **Chapters 1–5 Compact Checklist Strip:**
    - สรุปสถานะเล่ม 5 บทแบบแถวเดียวแนวนอน ไม่ต้องเลื่อนจอ (Above the fold 100%)

---

## 📌 เวอร์ชัน 2.3.0 (19 พฤศจิกายน 2569)
- **High-Density Bento Grid Dashboard Redesign (`src/app/(dashboard)/dashboard/page.tsx`):**
  - **Student Dashboard (8:4 Cockpit Bento Grid):**
    - **Compact Header & 4 Mini KPIs:** ปรับแถบหัวเรื่องให้กระชับ เพิ่มการ์ดสถิติ 4 ตัว (ความคืบหน้ารวม %, ความก้าวหน้าบท 1-5, ทค.2 สัปดาห์ปัจจุบัน, และสถานะการสอบหัวข้อ)
    - **Sidebar Widgets (4 cols):** เพิ่ม *กล่องข้อเสนอแนะล่าสุด (Sticky Feedback Widget)* ดึงคอมเมนต์ตรวจงานของอาจารย์ขึ้นมาแสดงทันที, *กล่องกำหนดการและวันนัดหมาย*, และ *การ์ดข้อมูลสมาชิกและที่ปรึกษา*
    - **Fix Revision Status Detection:** แก้ไขให้รองรับสถานะ `CHANGES_REQUESTED_TIER1` และ `CHANGES_REQUESTED_TIER2` อย่างถูกต้อง ทำให้นักศึกษาเห็นการแจ้งเตือนงานแก้ไขทันที
  - **Advisor Dashboard (Eliminate Zero-State Void):**
    - **Dual-Mode Review Desk:** แก้ปัญหากล่องเส้นประว่างเปล่าเมื่อไม่มีงานค้าง โดยสลับเป็นการแสดง *ประวัติการพิจารณาเอกสารล่าสุด (Recently Reviewed Activity)* 5 รายการล่าสุดพร้อมคอมเมนต์
    - **Upcoming Defense Appointments:** เพิ่มวิดเจ็ตแสดงวันสอบหัวข้อของกลุ่มในความดูแลที่ถูกนัดหมายไว้
  - **Course Instructor Dashboard (Dual-Mode Final Approval):**
    - **Dual-Mode Desk:** สลับแสดง *ประวัติการอนุมัติผลสมบูรณ์ล่าสุด (Tier 2)* เมื่อคิวตรวจว่าง
    - **Upcoming Defenses Hub:** แสดงคิวการสอบหัวข้อที่กำลังจะมาถึงเร็วๆ นี้
  - **System Admin Dashboard (Full Governance Center):**
    - ยกระดับจากหน้าจอว่างเปล่า 3 การ์ด เป็น **ศูนย์บริหารจัดการโครงสร้างระบบ (Administration Center)**:
      - 4 KPIs: นักศึกษา, อาจารย์, กลุ่มโครงงาน, และเอกสารใน Supabase Storage Bucket `submissions`
      - Left Pane: รายชื่อกลุ่มโครงงานที่สร้างล่าสุดในระบบ (Audit & Directory Log)
      - Right Pane: สถานะความพร้อมโครงสร้างพื้นฐาน (PostgreSQL Pooler 6543, Storage Bucket, RLS 13 ตาราง) และ Master Data Tools Launchpad

---

## 📌 เวอร์ชัน 2.2.0 (19 พฤศจิกายน 2569)
- **Role-Centric Dashboard Cockpit Architecture (`src/app/(dashboard)/dashboard/page.tsx`):**
  - **Eliminate Redundant Navigation & Clutter:**
    - ลบ **เมนูลัด (Quick Action Hub)** ออกจากแดชบอร์ดอาจารย์ประจำวิชา เนื่องจากซ้ำซ้อนกับ Sidebar ที่มีอยู่แล้ว
    - ลบ **วิดเจ็ตประกาศ (Announcements)** ออกจากแดชบอร์ดอาจารย์ที่ปรึกษา เพื่อลดสิ่งรบกวนสายตา โดยให้ดูผ่านหน้ากระดานประกาศเฉพาะทาง (`/announcements`)
    - ลบ **การ์ดลิงก์ ทค.2 ซ้ำซ้อน** ออกจากด้านล่างของแดชบอร์ดนักศึกษา
  - **Student Dashboard (Next-Action Guidance Cockpit):**
    - เพิ่ม **Dynamic Next-Action Hero Banner** ด้านบนสุดเพื่อระบุสิ่งที่นักศึกษาต้องทำต่อไปทันที:
      - แจ้งเตือนสีส้มเร่งด่วนเมื่อมีเอกสารถูก *ส่งกลับให้ปรับปรุงแก้ไข* พร้อมปุ่มเปิดหน้าแก้ไขทันที
      - แสดงสถานะสีฟ้าเมื่อเอกสาร *อยู่ระหว่างการพิจารณากลั่นกรอง* หรือ *รอการอนุมัติขั้นสุดท้าย*
      - ชี้แนะขั้นตอนถัดไปอัตโนมัติ (เช่น รอสอบหัวข้อ หรือ กำหนดส่งรายงานบทถัดไป)
  - **Advisor Dashboard (Advised Groups Health Tracker):**
    - อัปเกรดการ์ดกลุ่มในความดูแลเป็น **Student Health Matrix** แสดงความเคลื่อนไหวล่าสุด (Last Activity) และจำนวนวันนับจากอัปเดตล่าสุด
    - แสดงสัญญาณไฟสถานะสุขภาพ: 🟢 เคลื่อนไหวสม่ำเสมอ หรือ 🔴 เงียบหายเกิน 14 วัน เพื่อให้อาจารย์ที่ปรึกษาติดตามนักศึกษาได้ทันท่วงที
  - **Course Instructor Dashboard (Cohort Pipeline & Delinquency Radar):**
    - เพิ่ม **Cohort Stage Distribution Pipeline (5 ระยะ)** แสดงการกระจายตัวของทั้งรุ่น: *1) หาที่ปรึกษา, 2) รอสอบหัวข้อ, 3) รายงานบท 1-3, 4) รายงานบท 4-5, 5) พร้อมสอบจบ*
    - เพิ่ม **At-Risk / Delinquency Radar** ตรวจจับกลุ่มโครงงานที่ไม่มีความเคลื่อนไหวนานเกิน 14 วัน เพื่อให้อาจารย์ประจำวิชาบริหารจัดการเชิงรุกได้ทันที

---

## 📌 เวอร์ชัน 2.1.0 (19 พฤศจิกายน 2569)
- **Executive Dashboard Architecture (`src/app/(dashboard)/dashboard/page.tsx`):**
  - **Eliminate Wall-of-Cards Antipattern:** แก้ปัญหาการแสดงการ์ดตรวจงานขนาดใหญ่จำนวนมากที่ยืดยาวไม่มีที่สิ้นสุดในหน้าแรก ซึ่งซ้ำซ้อนกับหน้าคิวตรวจงาน (`/review/tier2` และ `/review/tier1`)
  - **Instructor Dashboard (อาจารย์ประจำวิชา):**
    - **4-Column KPI Metric Cards:** แสดงสถานะรออนุมัติขั้นสุดท้าย, กลุ่มรอลงผลสอบหัวข้อ, ความพร้อมทั้งรุ่น (ผ่านการสอบหัวข้อ %), และภาคเรียนปัจจุบัน
    - **Cohort Progress Barometer:** เพิ่มแถบวัดความก้าวหน้านักศึกษาทั้งวิชา (เช่น ผ่านการประเมินหัวข้อแล้วกี่ % จากทุกกลุ่ม) สำหรับรายงานผลภาพรวม
    - **Balanced 7:5 Split-Pane Layout:**
      - *ฝั่งซ้าย (7 cols)*: **รายการรอพิจารณาอนุมัติล่าสุด** แสดงในรูปแบบตารางแถวกะทัดรัด (Compact Rows) **จำกัดสูงสุด 5 รายการล่าสุด** พร้อมปุ่มลัดไปยังห้องพิจารณาอนุมัติทั้งหมด (ดูอีก X รายการ)
      - *ฝั่งขวา (5 cols)*: **ศูนย์บริหารจัดการด่วน (Quick Operations Hub)** รวมปุ่มลัดโพสต์ประกาศวิชา (`/announcements`), นัดหมายสอบ (`/exam-schedule`), ตั้งค่ารอบสัปดาห์ ทค.2 (`/instructor/schedule`), และคลังโครงงาน (`/projects`) พร้อมกล่องแจ้งเตือนกลุ่มที่รอลงผลสอบหัวข้อ
  - **Advisor Dashboard (อาจารย์ที่ปรึกษา):**
    - ปรับเป็นโครงสร้าง 7:5 Split-Pane แบบเดียวกัน: ฝั่งซ้ายเป็นรายการรอพิจารณาล่าสุด (จำกัด 5 รายการ) และฝั่งขวาเป็นการ์ดสรุปโครงงานในความดูแลที่ตอบรับแล้วพร้อมสถานะ

---

## 📌 เวอร์ชัน 2.0.0 (19 พฤศจิกายน 2569)
- **Institutional & Formal Academic Terminology Standardization (ทั้งระบบ 100%):**
  - ยกเลิกการใช้คำศัพท์กึ่งเกมหรือภาษาพูดที่ไม่เป็นทางการ เช่น *"ด่าน 1"*, *"ด่าน 2"*, *"ตรวจด่านสอง"*, *"ด่านประตูด่านแรก"*, *"ด่านสุดท้าย"*, *"ตีกลับ"*
  - ปรับใช้คำศัพท์มาตรฐานทางวิชาการและระเบียบสถาบันการศึกษาอย่างเป็นทางการ:
    - `ด่านประตูด่านแรก (Topic Defense Gate)` $\rightarrow$ **"ขั้นตอนประเมินหัวข้อ (Topic Defense Assessment)"**
    - `ระบบตรวจ 2 ด่าน` $\rightarrow$ **"กระบวนการพิจารณา 2 ลำดับขั้น (ที่ปรึกษา $\rightarrow$ ประจำวิชา)"**
    - `ด่าน 1 (ที่ปรึกษา)` $\rightarrow$ **"การพิจารณากลั่นกรองขั้นต้น (อาจารย์ที่ปรึกษา)"**
    - `ด่าน 2 (อาจารย์ประจำวิชา / ด่านสุดท้าย)` $\rightarrow$ **"การพิจารณาอนุมัติขั้นสุดท้าย (อาจารย์ประจำวิชา)"**
    - `คิวตรวจงาน (ด่านที่ 1)` $\rightarrow$ **"คิวพิจารณาเอกสาร (ที่ปรึกษา)"**
    - `คิวตรวจงาน (ด่านที่ 2)` $\rightarrow$ **"คิวพิจารณาอนุมัติ (ประจำวิชา)"**
    - `รอตรวจด่าน 1` $\rightarrow$ **"รออาจารย์ที่ปรึกษาพิจารณา"**
    - `รอตรวจด่าน 2` $\rightarrow$ **"รออาจารย์ประจำวิชาอนุมัติ"**
    - `สั่งให้แก้ไขโดยที่ปรึกษา` $\rightarrow$ **"ส่งกลับแก้ไขโดยที่ปรึกษา"**
    - `สั่งให้แก้ไข (ตีกลับให้นักศึกษา)` $\rightarrow$ **"ส่งกลับให้ปรับปรุงแก้ไข (ส่งคืนนักศึกษา)"**
    - `อนุมัติ (ส่งต่อเข้าคิวด่าน 2)` $\rightarrow$ **"เห็นชอบ (ส่งต่ออาจารย์ประจำวิชาอนุมัติ)"**
    - `ถอนผลการอนุมัติด่าน 1` $\rightarrow$ **"ยกเลิกการเห็นชอบ (ดึงเอกสารกลับมาพิจารณาทบทวนใหม่)"**
  - ครอบคลุมทั้ง `workflow.ts`, `Sidebar.tsx`, `ReviewCard.tsx`, `SubmissionBox.tsx`, `StickyFeedback.tsx`, `submissionActions.ts`, `GroupProjectArchiveView.tsx`, `DefenseClientView.tsx`, `Tk2ClientView.tsx`, และหน้า Dashboard / Review ทุก Role
- **Inner-Page Ergonomic Layouts & Functional Polish:**
  - **Student View (`/group`):** ปรับเป็น Balanced 7:5 Split-Pane แยกส่วนสมาชิกและอาจารย์ พร้อมย้าย Danger Zone ยุบกลุ่ม/ออกจากกลุ่มไว้ท้ายสุด
  - **Student View (`/defense`):** ลบกล่องประกาศด้านล่างที่ซ้ำซ้อน และเปลี่ยนเป็น Official Exam Assessment Pass
  - **Student View (`/chapters/[code]`):** ทำ Dynamic Highlighting แสดงขั้นตอนปัจจุบันของเอกสาร พร้อมเวลาและสถานะ
  - **Student View (`/tk2`):** เพิ่ม Semester Progress Matrix 18 สัปดาห์ แสดงภาพรวมทั้งเทอม
  - **Advisor View (`/review/tier1` & `ReviewCard`):** เพิ่มแถบ Quick Feedback Presets เติมคำแนะนำด่วนคลิกเดียว
  - **Advisor View (`/advisor/requests`):** เพิ่ม Workload & Quota Header Card แสดงสถานะกลุ่มในความดูแล
  - **Instructor View (`/instructor/schedule`):** เพิ่มป้ายสถานะสัปดาห์ (ปัจจุบัน / ผ่านแล้ว / อนาคต) และตารางขยายเวลาส่ง

---

## 📌 เวอร์ชัน 1.9.9 (19 พฤศจิกายน 2569)
- **UI Proportions, Scale & Typography Polish (`dashboard/page.tsx`):**
  - **Roadmap Stepper Ergonomic Scale:** ขยายขนาดวงกลม Node จาก 32px (`w-8 h-8`) เป็น 40px (`w-10 h-10`) พร้อมขยายไอคอนภายในเป็น 20px (`w-5 h-5`) และปรับแกนเส้นเชื่อมต่อให้ผ่านกึ่งกลางสมดุลที่ `top-5` (20px)
  - **Eliminate Tiny 10px Texts:** ปรับขยายขนาดฟอนต์ใต้จุดขั้นตอนทั้งหมด (ขั้นที่, ชื่องาน, ป้ายสถานะ, ลิงก์ Action) จาก `text-[10px]` เป็นมาตรฐาน **`text-xs` (12px)** ช่วยให้อ่านสบายตาและตรงตามมาตรฐาน WCAG
  - **Pixel-Perfect Chapter Card Heights:** กำหนด `min-h-[2.5rem]` ให้กับพื้นที่ชื่อบทที่ 1–5 เพื่อให้การ์ดทุกใบมีความสูงเท่ากันเสมอกัน 100% แม้ชื่อบทจะมี 1 บรรทัดหรือ 2 บรรทัด พร้อมขยายไอคอนกุญแจล็อกเป็น 16px (`w-4 h-4`)
  - **Legible Status Badges:** ขยายป้ายสถานะท้ายการ์ดบทที่ 1–5 และป้าย ทค.2 เป็น `text-xs font-semibold px-2.5 py-1` คมชัด มองเห็นสถานะได้ทันที
  - **Mobile Stepper Consistency:** ปรับขนาดตัวอักษรและวงกลมใน Mobile Stepper ให้เป็น `text-xs` และ `w-8 h-8` เท่ากันทุกขั้นตอน

---

## 📌 เวอร์ชัน 1.9.8 (19 พฤศจิกายน 2569)
- **Academic Formal Sidebar UI Redesign (`src/components/Sidebar.tsx`):**
  - **Balanced Visual Hierarchy & Ergonomics:** ออกแบบโครงสร้างแถบด้านข้าง (Sidebar) ใหม่ทั้งหมด ลดความฉูดฉาดของสีไอคอนและกรอบเมนู ปรับโทนเป็นสีธรรมชาติ (Slate Neutrals) ร่วมกับ Accent สีคราม (`indigo-600`) สไตล์ Modern Academic SaaS
  - **Structured Workflow Grouping:** จัดหมวดหมู่เมนูนักศึกษาตามลำดับขั้นตอนจริง: ขั้นตอนที่ 1 (หัวข้อ & กลุ่ม), ขั้นตอนที่ 2 (รายงานบทที่ 1–5), ขั้นตอนที่ 3 (บันทึกผล ทค.), และขั้นตอนที่ 4 (ส่วนประกอบเล่ม)
  - **Tree Guide Lines for Chapters:** เพิ่มเส้นนำสายตาแนวตั้ง (Subtle Tree Guides) ในหมวดบทที่ 1–5 และแบบฟอร์ม ทค. ช่วยให้ผู้ใช้เข้าใจลำดับชั้นเอกสารได้ง่ายและเป็นระเบียบ
  - **Semantic Micro-Status Icons:** แทนที่จุดสีแบบเดิมด้วยไอคอนสถานะมาตรฐานที่ชัดเจน (`CheckCircle2` ผ่าน, `Clock` รอตรวจ, `AlertCircle` สั่งแก้, `Lock` ล็อก) พร้อม Tooltip คำอธิบายภาษาไทย
  - **Sleek Project Summary Chip & Unified Profile Card:** ปรับการ์ดสรุปโครงงานปัจจุบันและนามบัตรผู้ใช้ที่ด้านล่างให้มีขนาดกะทัดรัด ตัวอักษรคมชัด และปุ่มออกจากระบบที่ปลอดภัย
- **Typography Polish:**
  - แก้ไขการแสดงผลสมการข้อความลูกศรลำดับการส่งงานบทที่ 1 ถึง 5 ใน `dashboard/page.tsx` จาก `$1 \rightarrow 2...$` ให้เป็นลูกศร Unicode `1 → 2 → 3 → 4 → 5` อย่างเรียบร้อย

---

## 📌 เวอร์ชัน 1.9.7 (19 พฤศจิกายน 2569)
- **Visual Design Foundations & WCAG 2.1 AA Compliance:**
  - ติดตั้งและบังคับใช้สเปกการออกแบบ `.agents/skills/visual-design-foundations/SKILL.md` (Typography, 8-pt Grid, Semantic Tokens, WCAG 2.1 AA)
  - **Keyboard Focus Rings:** เพิ่ม `focus-visible:ring-2` และ `focus-visible:ring-offset-2` ให้ปุ่มควบคุม, ฟิลด์กรอกข้อมูล, และแท็บกรองคิวตรวจงานทั้งหมด ป้องกันปัญหาการกดคีย์บอร์ดแล้วไม่เห็นตำแหน่งโฟกัส
  - **Touch Target Expansion (WCAG 2.5.5):** ขยายพื้นที่สัมผัสปุ่มไอคอนขนาดเล็ก (เช่น ปุ่มลบประกาศ, ปุ่มจัดการการแจ้งเตือน) เป็นขั้นต่ำ 36×36px พร้อม Padding ป้องกันการกดยากบนหน้าจอมือถือ
  - **Metadata Text Contrast:** ปรับเฉดสีข้อความกำกับ วันที่ และเวลา จาก `text-slate-400` ขึ้นเป็น `text-slate-500` เพื่อให้ Contrast Ratio เกินเกณฑ์ 4.5:1 (WCAG AA) บนพื้นหลังสีขาว

---

## 📌 เวอร์ชัน 1.9.6 (19 พฤศจิกายน 2569)
- **Dead Code & Legacy Artifacts Cleanup:**
  - ลบไฟล์ฐานข้อมูลจำลองเก่า `prisma/dev.db` (225 KB) ที่ตกค้างจากการทดสอบในเครื่องสมัยแรก (ปัจจุบันระบบรันบน Supabase PostgreSQL 100%)
  - ลบโฟลเดอร์ไฟล์อัปโหลดเก่า `uploads/` และ `public/uploads/` (~350 KB) ซึ่งเป็นตัวอย่างไฟล์ PDF ในเครื่องก่อนย้ายไปใช้ Private Cloud Storage
  - ล้างพื้นที่โปรเจกต์ ลดภาระของ Git repository และป้องกันความสับสนของทีมพัฒนาในอนาคต

---

## 📌 เวอร์ชัน 1.9.5 (19 พฤศจิกายน 2569)
- **Security & Password Hashing in Admin Actions:**
  - แก้ไข `createStudentAction` และ `createTeacherAction` ใน `src/actions/adminUserActions.ts` ให้เรียกใช้ `hashPassword(password)` แฮชรหัสผ่านด้วย Bcrypt ก่อนบันทึก ป้องกันรหัสผ่านหลุดเป็น Plain-text เมื่อ Admin สร้างผู้ใช้ใหม่
- **Performance & N+1 Removal in Server Actions:**
  - กำจัด Loop INSERT ใน `advisorRespondAction` และ `instructorRecordTopicDefenseAction` ใน `src/actions/groupAndDefenseActions.ts` โดยเปลี่ยนมาใช้ `prisma.notification.createMany` ส่งแจ้งเตือนรวดเดียวใน 1 คิวรี
  - ขนานคำสั่งคำนวณวันกำหนดส่ง 18 สัปดาห์ใน `updateSemesterStartDateAction` (`src/actions/scheduleActions.ts`) ด้วย `Promise.all` แทนการวนลูป 18 ครั้ง ลดเวลาประมวลผลจาก ~5.4 วินาที เหลือ ~0.3 วินาที
- **Lean Query & Parallelization:**
  - `src/app/(dashboard)/chapters/[code]/page.tsx`: ตัดการ Over-fetching ใน `allSubmissions` โดยกำหนด `select: { taskId, status, groupId, weekNumber }` และขนานคิวรีด้วย `Promise.all`
  - `src/app/(dashboard)/tk2/page.tsx`: รวมคิวรี `tk2Task` และ `schedules` ให้รันคู่ขนานกันด้วย `Promise.all` พร้อมตัดฟิลด์ที่ไม่จำเป็นใน `submittedBy` และ `reviewer`
- **Dynamic Academic Year:**
  - ปรับปรุงการออกรหัสโครงงานใน `createProjectGroupAction` ให้ดึง `academicYear` จากตาราง `semesterConfig` โดยอัตโนมัติ แทนการฮาร์ดโค้ด `PRJ-2569-`

---

## 📌 เวอร์ชัน 1.9.4 (19 พฤศจิกายน 2569)
- **Mobile Usability & Responsiveness:**
  - **Connected Stepper Adaptive View:** เพิ่มมุมมองแนวตั้ง (Vertical Flow) บนหน้าจอมือถือสำหรับแถบ Roadmap 5 ขั้นตอนในหน้า Dashboard ตัดปัญหาต้องไถเลื่อนแนวนอน (Horizontal Scroll) บนสมาร์ทโฟน
  - **Fluid Layout Padding:** ปรับ Padding ของ `<main>` ใน `layout.tsx` เป็น `p-4 sm:p-6 md:p-8` เพิ่มพื้นที่ใช้งานหน้าจอมือถืออีก 32px
  - **Header Responsive Constraints:** ปรับหัวตารางและชื่อระบบให้ตัดคำย่อ (Truncate) อย่างเรียบร้อย พร้อมซ่อนคำบรรยายภาษาอังกฤษบนจอเล็ก และจำกัดขนาด Popup การแจ้งเตือน `max-w-[calc(100vw-2rem)]` ป้องกันการล้นจอ
- **Delightful Empty States (Micro-interactions):**
  - ปรับปรุง Empty State ในคิวตรวจด่าน 1 ของที่ปรึกษา, คิวตรวจด่าน 2 ของอาจารย์ประจำวิชา, รายชื่อโครงงานในความดูแล และกระดานประกาศ ให้แสดงการ์ดพร้อมไอคอนชัดเจน (`CheckCircle2`, `Users`, `Megaphone`) สไตล์ Modern SaaS
- **Typography & Accessibility:**
  - ยกระดับ Badge สถานะและบทบาทใน Sidebar และ Dashboard จากตัวอักษรเล็ก `text-[10px]` เป็น `text-xs font-bold` เพื่อเพิ่ม Contrast และความคมชัดสบายตา

---

## 📌 เวอร์ชัน 1.9.3 (16 พฤศจิกายน 2569)
- **Production Authentication Hardening (`src/lib/session.ts`):**
  - ติดตั้ง `bcryptjs` เข้ารหัสรหัสผ่านด้วย Salt Rounds 10
  - ระบบ **Transparent Lazy Migration**: ผู้ใช้เดิมที่เก็บรหัสผ่านแบบ Plain-text เมื่อล็อกอินสำเร็จ ระบบจะตรวจจับและอัปเกรดเป็น Bcrypt Hash ลงฐานข้อมูล Supabase อัตโนมัติในพื้นหลังโดยไม่สะดุด
  - แปลงคุกกี้เซสชันจาก `session_user_id` แบบเดิม มาเป็น **Cryptographically Signed Session Token** (`session_token`) โดยใช้ HMAC-SHA256 พร้อมการเปรียบเทียบแบบ Constant-time (`crypto.timingSafeEqual`) ป้องกันการปลอมแปลงและ Session Hijacking ผ่าน DevTools 100%
  - เพิ่ม `AUTH_SECRET` ใน `.env` และ `.env.example`
- **Streaming UI & Perceived Speed:**
  - สร้าง `src/app/(dashboard)/loading.tsx` (Skeleton Loaders) ตอบสนองทันทีในระดับ <50 ms เมื่อผู้ใช้คลิกเปลี่ยนหน้าเมนู
- **Error Resilience:**
  - สร้าง `src/app/(dashboard)/error.tsx` (React Error Boundary) ดักจับ Network Drop และ Supabase Pooler Timeout อย่างสง่างาม พร้อมปุ่ม Retry
- **Master Data Caching:**
  - สร้าง `src/lib/masterData.ts` ใช้ `unstable_cache` แคชโครงสร้างบทเรียนและงานกำหนดส่ง (`taskCategories`) ลดภาระคิวรีฐานข้อมูลใน `layout.tsx` ลง 1 รอบทุกการเปลี่ยนหน้า
- **Verification:** ผ่านชุดทดสอบความปลอดภัย 8 ข้อ (แฮชรหัสผ่าน, ป้องกัน Tampering, ป้องกัน Token ปลอม, ป้องกัน Token หมดอายุ) และทดสอบ Live Lazy Rehash บน Supabase สำเร็จ 100%

---

## 📌 เวอร์ชัน 1.9.2 (16 พฤศจิกายน 2569)
- **Performance & Parallelization:** แปลง Sequential Query Waterfalls ให้เป็น `Promise.all` ในหน้าหลัก:
  - `/dashboard`: ขนานคำสั่งคิวตรวจและสถิติของอาจารย์ประจำวิชา (เร็วขึ้น 2.3x) และที่ปรึกษา
  - `/projects/[id]`: ขนานคิวรีข้อมูลกลุ่ม, Tasks บทที่ 1–5, ทค.2, และภาคผนวกพร้อมกัน (ลด Latency ลงกว่า 1 วินาทีต่อรอบ)
  - `/projects`: ขนานคิวรีโครงการและรายชื่อที่ปรึกษา
  - `/defense`: ขนานคิวรีกลุ่มที่มีสิทธิ์สอบ, ประกาศ และตารางสอบ
- **Security & Data Hardening (Eliminate Over-fetching):**
  - `getDemoUsers()` ใน `src/lib/auth.ts`: ใช้ `select: { id, name, role, username }` กำจัดฟิลด์ `password` และ `bio` หลุดปนใน Payload ส่วนกลาง (ลด Payload ลง 75%)
  - กำหนด `select` เฉพาะฟิลด์ที่ใช้จริงใน `/projects`, `/projects/[id]`, `/review/tier1`, `/review/tier2`, `/announcements`, และ `/api/files/[filename]` ตัดข้อมูลที่ไม่จำเป็นออกกว่า 60–87%

---

## 📌 เวอร์ชัน 1.9.1 (15 พฤศจิกายน 2569)
- **Fix (Client Directive):** เพิ่ม `"use client";` ให้กับ `src/app/(dashboard)/tk-forms/page.tsx` แก้ไขปัญหาหน้าเว็บแครช (Runtime Error) จากการใส่ `onClick` ใน Server Component
- **Fix (Schema Mapping):** แก้ไขการอ้างอิงฟิลด์รหัสนักศึกษาใน `ProjectsDirectoryClientView.tsx` และ `GroupProjectArchiveView.tsx` จาก `studentId` เป็น `studentCode` / `username` ส่งผลให้:
  - การค้นหาด้วยรหัสนักศึกษาในหน้า `/projects` ทำงานถูกต้อง 100%
  - หน้ารายละเอียดกลุ่ม `/projects/[id]` แสดงรหัสนักศึกษาจริงแทนข้อความ "ไม่มีรหัส"
- **Docs (Refactoring):** จัดระเบียบเอกสารใหม่ ย่อ `Rule.main.md` ให้เป็น Living Rule ที่กระชับ และย้ายบันทึกประวัติการแก้บั๊กมายัง `docs/CHANGELOG.md`

---

## 📌 เวอร์ชัน 1.9.0 (15 พฤศจิกายน 2569)
- **Roadmap Adjustment:** เลื่อนการทดสอบโหลดขนาดใหญ่ (k6 Load Testing) และการสร้าง Mock Data 50,000 แถว (`seed-bulk.ts`) ไปดำเนินการในระยะสุดท้ายหลังพัฒนาระบบเสร็จสมบูรณ์ทั้งหมด เพื่อประหยัดโควตาดิสก์ของ Supabase Free Tier (500 MB)

---

## 📌 เวอร์ชัน 1.8.0 (14 พฤศจิกายน 2569)
- **Performance (Parallel Queries):** ปรับปรุง `src/app/(dashboard)/layout.tsx` และหน้า Dashboard ให้ใช้ `Promise.all` ดึงข้อมูลผู้ใช้, สถิติ, หมวดหมู่งาน, และการแจ้งเตือนพร้อมกัน ลดผลกระทบจาก Latency ไทย-สิงคโปร์ลง 60%
- **Feature (Undo Approval):** เพิ่ม Server Action `undoAdvisorApprovalAction` ให้อาจารย์ที่ปรึกษาสามารถกดถอนผลอนุมัติ (ดึงงานจากคิวด่าน 2 กลับมาด่าน 1) ได้ตราบใดที่อาจารย์ประจำวิชายังไม่ได้ตรวจ
- **Search Hardening (Thai Unicode NFC):** เพิ่มฟังก์ชัน `normalizeSearchText()` ใช้ `.normalize("NFC")` และ Whitespace Collapsing ในหน้า `/projects` แก้ปัญหาค้นหาภาษาไทยไม่เจอบนระบบปฏิบัติการต่างกัน
- **URL Query Sync:** ซิงค์ตัวกรองหน้า `/projects` เข้ากับ URL Query Parameters (`?q=&advisor=&defense=`) ด้วย `window.history.replaceState` เพื่อจำสถานะการค้นหาเมื่อผู้ใช้กดย้อนกลับ (Browser Back)

---

## 📌 เวอร์ชัน 1.7.0 (13 พฤศจิกายน 2569)
- **Security (Row Level Security - RLS):** เปิดใช้งาน RLS บนตารางข้อมูลทั้ง 13 ตารางใน Supabase PostgreSQL
- **Security (Private Cloud Storage):** ย้ายการจัดเก็บไฟล์เอกสารจากฮาร์ดดิสก์เซิร์ฟเวอร์ไปยัง Supabase Cloud Storage (Private Bucket: `submissions`)
- **Protected File Streaming:** สตรีมไฟล์ผ่าน Protected Route Handler `/api/files/[filename]` พร้อมตรวจสอบสิทธิ์ 3 ชั้น, ป้องกัน Directory Traversal ด้วย `path.basename()`, และตั้งค่า `Cache-Control: private, no-store`

---

## 📌 เวอร์ชัน 1.6.0 และก่อนหน้า
- **Security (Magic Bytes Validation):** เพิ่มการตรวจสอบไบนารีส่วนหัวของไฟล์จริงใน `submitDeliverableAction` (PDF: `%PDF-`, DOCX: `PK\x03\x04`) ป้องกันการหลอกเปลี่ยนนามสกุลไฟล์
- **Orphan File GC:** เพิ่มกลไกลบไฟล์เก่าเมื่อสลับนามสกุลไฟล์ (`.pdf` ↔ `.docx`) และลบไฟล์เอกสารในระบบจัดเก็บเมื่อมีการสั่งยุบกลุ่มโครงงาน
- **Sequential Prerequisite Gate:** ตรวจสอบลำดับการส่งบทที่ 1–5 ใน Server Action ไม่ให้นักศึกษาข้ามขั้นตอน
- **Topic Defense Gate:** ล็อกการส่งงานบทที่ 1-5 และ ทค.2 จนกว่ากลุ่มจะผ่านการสอบนำเสนอหัวข้อ
- **Strict Invitee Isolation:** แยกสิทธิ์นักศึกษาที่อยู่ระหว่างรอตอบรับคำเชิญ (`PENDING`) ไม่ให้เห็นข้อมูลภายในกลุ่ม หรือสั่งการใด ๆ ในกลุ่มจนกว่าจะตอบรับ
