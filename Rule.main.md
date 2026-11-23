# Rule.main: สถาปัตยกรรม กฎเกณฑ์ และข้อกำหนดของระบบ
## ระบบบริหารจัดการวิชาโครงการ (Student Project Management System)

> **เวอร์ชัน:** 2.3.1 | **ปรับปรุงล่าสุด:** 19 พฤศจิกายน 2569  
> **ฐานข้อมูลและคลังไฟล์:** Supabase Cloud (Singapore: `ap-southeast-1`) — PostgreSQL (PgBouncer Pooler พอร์ต 6543, RLS 13 ตาราง) + Private Cloud Storage Bucket (`submissions`)  
> **แผนการพัฒนาต่อไป:** [docs/ROADMAP.md](docs/ROADMAP.md) | **ปัญหาและข้อจำกัด:** [docs/ISSUES_AND_LIMITATIONS.md](docs/ISSUES_AND_LIMITATIONS.md)  
> **ประวัติการแก้บั๊ก:** [docs/CHANGELOG.md](docs/CHANGELOG.md) | **คู่มือติดตั้งเซิร์ฟเวอร์:** [DEPLOYMENT.md](DEPLOYMENT.md)

---

## 1. บทนำและเป้าหมายของระบบ (System Vision)
ระบบบริหารจัดการวิชาโครงการสำหรับนักศึกษาและอาจารย์ เปลี่ยนผ่านกระบวนการเดินเอกสารแบบกระดาษสู่ระบบดิจิทัลแบบครบวงจร โดยมีหลักการสำคัญ:
1. **รักษาลำดับขั้นตอนอย่างเคร่งครัด (Gate Enforcement):** ไม่ยินยอมให้นักศึกษาข้ามขั้นตอนสำคัญ เช่น ต้องผ่านการสอบหัวข้อ (Topic Defense) ก่อน จึงจะปลดล็อกให้ส่งบทที่ 1–5 และ ทค.2 ได้
2. **การตรวจประเมิน 2 ระดับ (Two-Tier Review Loop):** การพิจารณากลั่นกรองขั้นต้นโดยอาจารย์ที่ปรึกษา (Tier 1) → การพิจารณาอนุมัติขั้นสุดท้ายโดยอาจารย์ประจำวิชา (Tier 2)
3. **กล่องส่งงานเดี่ยวเขียนทับ (Single Submission Box Overwrite):** จัดเก็บเฉพาะไฟล์เวอร์ชันล่าสุดของแต่ละกลุ่มในแต่ละงาน เพื่อประหยัดพื้นที่จัดเก็บ แต่บันทึกประวัติข้อเสนอแนะ (Sticky Feedback) ไว้อย่างครบถ้วน
4. **ความปลอดภัยระดับสูง (Enterprise Hardening):** ตรวจสอบสิทธิ์ที่ Server Actions เสมอ, สตรีมไฟล์ผ่าน Protected Route, ตรวจสอบ Magic Bytes, และใช้งาน Database Transactions ป้องกัน Race Condition

---

## 2. เมทริกซ์สิทธิ์ 4 บทบาท (4-Role Permission Matrix)

| สิทธิ์การใช้งาน (Permissions) | Admin (แอดมิน) | Advisor (ที่ปรึกษา) | Instructor (ประจำวิชา) | Student (นักศึกษา) |
| :--- | :---: | :---: | :---: | :---: |
| **จัดการรายชื่อผู้ใช้/นำเข้าข้อมูล** | ✅ (ทำได้ผู้เดียว) | ❌ | ❌ | ❌ |
| **สร้างกลุ่ม / เชิญเพื่อน / ทำเดี่ยว** | ❌ | ❌ | ❌ | ✅ |
| **ยื่นขออาจารย์ที่ปรึกษา** | ❌ | ❌ | ❌ | ✅ (เฉพาะหัวหน้ากลุ่ม) |
| **ตอบรับ / ปฏิเสธการเป็นที่ปรึกษา** | ❌ | ✅ | ❌ | ❌ |
| **แก้ไขโปรไฟล์ความเชี่ยวชาญ (Bio/Expertise)** | ❌ | ✅ | ❌ | ❌ |
| **พิจารณากลั่นกรองขั้นต้น (Tier 1 Review)** | ❌ (ห้ามตรวจเด็ดขาด) | ✅ (เฉพาะกลุ่มตนเอง) | ❌ | ❌ |
| **พิจารณาอนุมัติขั้นสุดท้าย (Tier 2 Review)** | ❌ (ห้ามตรวจเด็ดขาด) | ❌ | ✅ (ทุกกลุ่มในวิชา) | ❌ |
| **บันทึกผลการสอบหัวข้อ (Topic Defense)** | ❌ (ห้ามให้คะแนน) | ❌ | ✅ (ทำได้ผู้เดียว) | ❌ |
| **เปิดดูคลังโครงงานทั้งหมด (`/projects`)** | ✅ | ❌ | ✅ | ❌ |
| **เปิดดูโครงงานในความดูแล (`/projects`)** | ❌ | ✅ (เฉพาะกลุ่มตนเอง) | ❌ | ❌ |
| **ดูตัวอย่างเอกสาร (Document Preview)** | ✅ | ✅ | ✅ | ✅ (เฉพาะกลุ่มตนเอง) |
| **ออกประกาศข่าวสาร / กำหนดตารางสอบ** | ❌ | ❌ | ✅ | ❌ |
| **กำหนดช่วงเวลา ทค.2 (18 สัปดาห์)** | ❌ | ❌ | ✅ | ❌ |
| **ส่งงาน / ยกเลิกการส่ง (Unsubmit)** | ❌ | ❌ | ❌ | ✅ (เฉพาะสมาชิกกลุ่ม) |

> ⚠️ **กฎเหล็กเรื่องสิทธิ์ของ Admin:** Admin ดูแลเฉพาะความสงบเรียบร้อยของฐานข้อมูลและรายชื่อผู้ใช้งานเท่านั้น **ไม่มีสิทธิ์** เข้าไปตรวจงาน อนุมัติเอกสาร หรือลงคะแนนการสอบหัวข้อของนักศึกษาโดยเด็ดขาด

---

## 3. กฎเกณฑ์และตรรกะการดำเนินงาน (Core Workflows)

### 3.1 การจัดกลุ่มและอาจารย์ที่ปรึกษา (Group & Advisor Lifecycle)
* **การสร้างกลุ่มและสมาชิกภาพ:**
  - นักศึกษาสามารถทำเดี่ยว (Solo) หรือจับกลุ่มได้ ผู้สร้างกลุ่มจะมีบทบาทเป็น **หัวหน้าโครงงาน (`LEADER`)**
  - สมาชิกที่ถูกเชิญแต่ยังไม่ตอบรับ (`status: PENDING`) จะไม่ถือว่ามีกลุ่ม และจะไม่เห็นรายละเอียดข้อมูลในกลุ่มจนกว่าจะกดยอมรับ
  - หัวหน้ากลุ่มเท่านั้นที่มีสิทธิ์: เชิญสมาชิกเพิ่ม, ลบสมาชิก, ยื่น/ยกเลิกคำขออาจารย์ที่ปรึกษา, แก้ไขชื่อโครงงาน, และยุบกลุ่ม
* **การยื่นขออาจารย์ที่ปรึกษา:**
  - สมาชิกทุกคนต้องตอบรับเข้าร่วมกลุ่มให้ครบก่อน (`PENDING = 0`) จึงจะยื่นขออาจารย์ที่ปรึกษาได้
  - ยื่นคำขอได้ครั้งละ 1 ท่าน (เพื่อป้องกันการยื่นหว่าน)
* **การล็อกกลุ่มถาวร (`isLocked = true`):**
  - เมื่ออาจารย์กดยอมรับในระบบ กลุ่มจะเปลี่ยนสถานะเป็น `ADVISOR_ACCEPTED` และถูก**ล็อกถาวรทันที**
  - เมื่อถูกล็อก: ปิดการแก้ไขชื่อ, ปิดการเพิ่ม/ลบสมาชิก, และปิดการออกจากกลุ่ม เพื่อป้องกันข้อพิพาทเรื่องสมาชิก
  - ระบบจะลบคำเชิญที่ค้างอยู่ (`PENDING`) ของกลุ่มนี้ทิ้งอัตโนมัติ

### 3.2 ประตูด่านแรก: การสอบนำเสนอหัวข้อ (Topic Defense Gate)
* กลุ่มที่มีอาจารย์ที่ปรึกษาแล้ว ต้องยื่นขอสอบหัวข้อโครงงาน
* อาจารย์ประจำวิชาเป็นผู้กำหนดวันเวลา/ห้องสอบ และเป็นผู้บันทึกผลสอบ (`PASSED` หรือ `REVISION_REQUIRED`)
* **Topic Defense Gate Rule:** ตราบใดที่สถานะการสอบหัวข้อยังไม่เป็น `PASSED` ระบบจะล็อกไม่ให้ส่งรายงานบทที่ 1–5 และ ทค.2 ทั้งใน UI และ Server Actions

### 3.3 ระบบส่งและตรวจงาน 2 ระดับ (Two-Tier Review Loop)
* **การส่งงานของนักศึกษา:**
  - ส่งได้เฉพาะไฟล์ `.pdf` หรือ `.docx` ขนาดไม่เกิน 25 MB
  - ส่งงานเรียงตามลำดับบท (Sequential Prerequisite): ต้องได้รับการอนุมัติผ่านสมบูรณ์ในบทก่อนหน้าก่อน จึงจะส่งบทถัดไปได้
  - **Single Submission Box Overwrite:** การส่งใหม่จะเขียนทับไฟล์เดิมของงานนั้นเสมอ โดยระบบจะสร้างชื่อไฟล์แบบคาดเดาได้ (เช่น `submission_{groupId}_{taskId}.pdf`) และลบไฟล์นามสกุลเดิมออกจากระบบจัดเก็บอัตโนมัติ
* **การยกเลิกการส่งงาน (Unsubmit / Recall):**
  - นักศึกษาสามารถกดยกเลิกการส่งงานที่อยู่ในคิวรอตรวจ (`SUBMITTED_TIER1` หรือ `SUBMITTED_TIER2`) เพื่อนำกลับมาเป็น `DRAFT` และแก้ไขไฟล์ใหม่ได้
* **ขั้นตอนการตรวจ 2 ระดับ:**
  - **ระดับที่ 1 (อาจารย์ที่ปรึกษา):** ตรวจพิจารณากลั่นกรองเฉพาะกลุ่มที่ตนดูแล หากเห็นชอบจะส่งต่อเข้าคิวระดับที่ 2 หากสั่งแก้ไขจะส่งกลับไปที่นักศึกษา
  - **ระดับที่ 2 (อาจารย์ประจำวิชา):** พิจารณาอนุมัติขั้นสุดท้าย หากอนุมัติสถานะจะเป็น `APPROVED` (อนุมัติผลสมบูรณ์และปลดล็อกบทถัดไป) หากสั่งแก้ไขจะส่งกลับไปที่นักศึกษา (และเมื่อนักศึกษาส่งใหม่ งานจะวนกลับไปเริ่มตรวจที่ระดับที่ 1 ใหม่เสมอ)
  - **การถอนความเห็นชอบระดับที่ 1 (Undo Advisor Approval):** อาจารย์ที่ปรึกษาสามารถดึงงานที่รออยู่ในคิวระดับที่ 2 กลับมาพิจารณาทบทวนใหม่ได้ ตราบใดที่อาจารย์ประจำวิชายังไม่ได้ตรวจพิจารณา
* **กระดาษแปะหน้ากล่อง (Sticky Feedback):** ทุกการตรวจ สั่งแก้ หรือถอนผลอนุมัติ จะถูกบันทึกลงประวัติ Feedback แบบ Append-Only โดยไม่ลบประวัติเดิม

### 3.4 รายงานความก้าวหน้ารายสัปดาห์ (แบบ ทค.2)
* แบ่งรอบการส่งออกเป็น 18 สัปดาห์ โดยอาจารย์ประจำวิชากำหนดวันเริ่มต้นภาคเรียนเพียงครั้งเดียว
* มีระบบ Server-Side Date Verification ป้องกันการส่งงานล่วงหน้าในสัปดาห์ที่ยังไม่ถึงกำหนดเปิดรับ
* มีปุ่มให้อาจารย์ประจำวิชาปรับขยายวันปิดรับงาน (Extend Deadline) รายสัปดาห์ได้

### 3.5 ระบบพรีวิวเอกสารในตัว (Inline Document Preview)
* ไฟล์ PDF สามารถเปิดดูตัวอย่างผ่าน Modal บนเบราว์เซอร์ได้ทันทีโดยไม่ต้องดาวน์โหลด
* ไฟล์ DOCX มีปุ่มดาวน์โหลดตรง พร้อมคำแนะนำให้นักศึกษาแปลงเป็น PDF ในการส่งครั้งถัดไป

---

## 4. มาตรฐานความปลอดภัยและระบบจัดเก็บไฟล์ (Security Architecture)

1. **Private Cloud Storage:** ไฟล์เอกสารจัดเก็บใน Supabase Storage Private Bucket (`submissions`) ห้ามเปิด Public Access เด็ดขาด
2. **Protected API Route (`/api/files/[filename]`):** ให้บริการไฟล์ผ่าน Route Handler ที่ตรวจสอบสิทธิ์ 3 ชั้น (Authentication, Path Traversal Defense, และ Role-Based Access Control)
3. **MIME-Type Spoofing Protection:** ตรวจสอบ Magic Bytes (Binary Header) ของไฟล์จริง (PDF: `%PDF-`, DOCX: `PK\x03\x04`) ป้องกันการปลอมแปลงนามสกุลไฟล์อันตราย
4. **Row Level Security (RLS):** เปิดใช้งาน RLS บนตารางข้อมูลทั้ง 13 ตารางใน Supabase PostgreSQL
5. **Database Transactions (`prisma.$transaction`):** ครอบคลุมการทำงานที่เกี่ยวพันกับหลายตาราง หรือมีโอกาสเกิด Race Condition (เช่น การตรวจงานกับการกดยกเลิกส่งพร้อมกัน)
6. **Parallelized Queries (`Promise.all`):** คิวรีข้อมูลอิสระแบบขนานใน Server Components เพื่อลด Network Latency ไทย-สิงคโปร์

---

## 5. โครงสร้างฐานข้อมูล (Database Schema Reference)

ฐานข้อมูลประกอบด้วย 13 Models หลักใน `prisma/schema.prisma`:

```mermaid
erDiagram
    User ||--o{ GroupMember : "belongs to"
    User ||--o{ ProjectGroup : "advises"
    User ||--o{ Submission : "submits"
    User ||--o{ Feedback : "reviews"
    User ||--o{ Notification : "receives"
    User ||--o{ Announcement : "creates"
    
    ProjectGroup ||--o{ GroupMember : "has"
    ProjectGroup ||--o| TopicDefense : "has"
    ProjectGroup ||--o{ Submission : "owns"
    
    DeliverableTask ||--o{ Submission : "receives"
    DeliverableTask }o--|| TaskCategory : "categorized under"
    DeliverableTask ||--o| DeliverableTask : "prerequisite of"
    
    Submission ||--o{ Feedback : "has sticky"
    Submission }o--o| WeeklyTk2Schedule : "belongs to week"
```

### รายการ Models:
1. **`User`:** `id`, `username`, `password`, `name`, `role`, `email`, `department`, `studentCode`, `expertise`, `bio`, `createdAt`, `updatedAt`
2. **`ProjectGroup`:** `id`, `projectCode`, `titleTh`, `titleEn`, `status`, `isLocked`, `advisorId`, `createdAt`, `updatedAt`
3. **`GroupMember`:** `id`, `groupId`, `userId`, `roleInGroup`, `status`, `joinedAt`
4. **`TopicDefense`:** `id`, `groupId`, `status`, `scheduledDate`, `room`, `examNote`, `examinedAt`, `createdAt`, `updatedAt`
5. **`TaskCategory`:** `id`, `title`, `code`, `sequence`, `createdAt`, `updatedAt`
6. **`DeliverableTask`:** `id`, `categoryId`, `title`, `code`, `description`, `sequence`, `isSequentialPrerequisite`, `prerequisiteTaskId`, `requiresTopicDefense`, `reviewTier`, `createdAt`, `updatedAt`
7. **`WeeklyTk2Schedule`:** `id`, `weekNumber`, `title`, `startDate`, `endDate`, `createdAt`, `updatedAt`
8. **`Submission`:** `id`, `groupId`, `taskId`, `weekNumber`, `weeklyScheduleId`, `filePath`, `fileName`, `fileSize`, `fileType`, `submittedById`, `submittedAt`, `status`, `createdAt`, `updatedAt`
9. **`Feedback`:** `id`, `submissionId`, `reviewerId`, `reviewerTier`, `action`, `comment`, `createdAt`
10. **`Announcement`:** `id`, `title`, `content`, `isPinned`, `authorId`, `createdAt`, `updatedAt`
11. **`ExamSchedule`:** `id`, `title`, `examType`, `examDate`, `location`, `description`, `createdAt`, `updatedAt`
12. **`Notification`:** `id`, `userId`, `title`, `message`, `link`, `isRead`, `createdAt`
13. **`SemesterConfig`:** `id`, `academicYear`, `semester`, `startDate`, `totalWeeks`, `createdAt`, `updatedAt`

---

## 6. แผนงานการพัฒนาต่อไป (Roadmap & Next Steps)
ดูรายละเอียดแผนงาน ฉบับเต็มได้ที่ [docs/ROADMAP.md](docs/ROADMAP.md)

* **ระยะที่ 1 (Priority ถัดไป):** ระบบส่งออกรายงานสรุป ทค.2 และสถานะการตรวจเป็นไฟล์ Excel (.xlsx) สำหรับตัดเกรด
* **ระยะที่ 2:** ระบบสอบจบโครงงาน (Final Defense Gate) และการอัปโหลดเล่มสมบูรณ์
* **ระยะที่ 3:** ยกระดับความปลอดภัยสู่ Production (JWT + bcrypt + SSO)
* **ระยะที่ 4:** การแจ้งเตือน Realtime (SSE / WebSockets) และ Dark Mode
* **ระยะสุดท้าย:** การทดสอบยิงโหลด k6 (`load-test.js`) และ Seeding 50,000 แถว (`seed-bulk.ts`) เมื่อฟังก์ชันเสร็จสมบูรณ์ทั้งหมด
