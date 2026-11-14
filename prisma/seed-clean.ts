// Clean Slate Seeder for Student Project Management System
// Resets the system with all users, tasks, and schedules, but ZERO groups and ZERO submissions!
import { PrismaClient } from "@prisma/client";
import { createClient } from "@supabase/supabase-js";
import { addDays, subDays, startOfWeek } from "date-fns";
import fs from "node:fs/promises";
import path from "node:path";

const prisma = new PrismaClient();

async function main() {
  console.log("🧹 1. Cleaning database & all project data...");
  await prisma.notification.deleteMany();
  await prisma.announcement.deleteMany();
  await prisma.examSchedule.deleteMany();
  await prisma.feedback.deleteMany();
  await prisma.submission.deleteMany();
  await prisma.topicDefense.deleteMany();
  await prisma.groupMember.deleteMany();
  await prisma.projectGroup.deleteMany();
  await prisma.deliverableTask.deleteMany();
  await prisma.taskCategory.deleteMany();
  await prisma.weeklyTk2Schedule.deleteMany();
  await prisma.semesterConfig.deleteMany();
  await prisma.user.deleteMany();

  // Clean Supabase Cloud Storage bucket 'submissions'
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://ooeoyqueyxfzhcxwcjur.supabase.co";
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (supabaseKey) {
    try {
      const supabase = createClient(supabaseUrl, supabaseKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: files } = await supabase.storage.from("submissions").list();
      if (files && files.length > 0) {
        const fileNames = files.map((f) => f.name);
        await supabase.storage.from("submissions").remove(fileNames);
        console.log(`🧹 Cleaned ${fileNames.length} files from Supabase Storage 'submissions' bucket!`);
      }
    } catch (err) {
      console.warn("Could not clean Supabase Storage files during clean seed:", err);
    }
  }

  // Clean both uploads and public/uploads folders so no leftover files clutter the system
  for (const dirName of ["uploads", path.join("public", "uploads")]) {
    try {
      const uploadDir = path.join(process.cwd(), dirName);
      const files = await fs.readdir(uploadDir);
      for (const f of files) {
        if (f !== ".gitkeep") {
          await fs.unlink(path.join(uploadDir, f));
        }
      }
      console.log(`🧹 Cleaned ${dirName} directory successfully!`);
    } catch {
      // Ignore if directory doesn't exist yet
    }
  }

  console.log("📅 2. Seeding Semester & 18-week TK2 Schedules...");
  const today = new Date();
  const currentWeekStart = startOfWeek(today, { weekStartsOn: 1 });
  const semesterStartDate = subDays(currentWeekStart, 21); // Week 4 currently

  await prisma.semesterConfig.create({
    data: {
      id: "CURRENT",
      academicYear: "2569",
      semester: 1,
      startDate: semesterStartDate,
      totalWeeks: 18,
    },
  });

  for (let i = 1; i <= 18; i++) {
    const start = addDays(semesterStartDate, (i - 1) * 7);
    const end = addDays(start, 6);
    end.setHours(23, 59, 59, 999);

    await prisma.weeklyTk2Schedule.create({
      data: {
        weekNumber: i,
        title: `สัปดาห์ที่ ${i}`,
        startDate: start,
        endDate: end,
      },
    });
  }

  console.log("📚 3. Seeding Categories & Deliverable Tasks...");
  const catChapters = await prisma.taskCategory.create({
    data: {
      code: "CHAPTERS",
      title: "หมวดบทที่ 1–5 (เอกสารโครงงาน)",
      sequence: 1,
    },
  });

  const catTkForms = await prisma.taskCategory.create({
    data: {
      code: "TK_FORMS",
      title: "หมวดแบบฟอร์ม ทค.",
      sequence: 2,
    },
  });

  const catAppendix = await prisma.taskCategory.create({
    data: {
      code: "APPENDIX",
      title: "หมวดภาคผนวกและส่วนประกอบเล่ม",
      sequence: 3,
    },
  });

  // Chapters 1 to 5 with Sequential Prerequisite
  const ch1 = await prisma.deliverableTask.create({
    data: {
      categoryId: catChapters.id,
      code: "CH1",
      title: "บทที่ 1: บทนำและที่มาของโครงงาน",
      description: "บทนำ ความเป็นมา วัตถุประสงค์ ขอบเขต และประโยชน์ที่คาดว่าจะได้รับ",
      sequence: 1,
      isSequentialPrerequisite: false,
      requiresTopicDefense: true,
      reviewTier: 2,
    },
  });

  const ch2 = await prisma.deliverableTask.create({
    data: {
      categoryId: catChapters.id,
      code: "CH2",
      title: "บทที่ 2: ทฤษฎีและงานวิจัยที่เกี่ยวข้อง",
      description: "ทฤษฎี เทคโนโลยี และงานวิจัยที่เกี่ยวข้องที่นำมาประยุกต์ใช้",
      sequence: 2,
      isSequentialPrerequisite: true,
      prerequisiteTaskId: ch1.id,
      requiresTopicDefense: true,
      reviewTier: 2,
    },
  });

  const ch3 = await prisma.deliverableTask.create({
    data: {
      categoryId: catChapters.id,
      code: "CH3",
      title: "บทที่ 3: วิธีการดำเนินงานและสถาปัตยกรรมระบบ",
      description: "ขั้นตอนการพัฒนา ผังระบบ การออกแบบฐานข้อมูล และวิธีทดลอง",
      sequence: 3,
      isSequentialPrerequisite: true,
      prerequisiteTaskId: ch2.id,
      requiresTopicDefense: true,
      reviewTier: 2,
    },
  });

  const ch4 = await prisma.deliverableTask.create({
    data: {
      categoryId: catChapters.id,
      code: "CH4",
      title: "บทที่ 4: ผลการดำเนินงานและการทดสอบ",
      description: "ผลการทดสอบระบบ การทำงานของซอฟต์แวร์/ฮาร์ดแวร์ และผลวิเคราะห์",
      sequence: 4,
      isSequentialPrerequisite: true,
      prerequisiteTaskId: ch3.id,
      requiresTopicDefense: true,
      reviewTier: 2,
    },
  });

  await prisma.deliverableTask.create({
    data: {
      categoryId: catChapters.id,
      code: "CH5",
      title: "บทที่ 5: สรุปผล อภิปรายผล และข้อเสนอแนะ",
      description: "สรุปการดำเนินงาน ปัญหาอุปสรรค ข้อจำกัด และข้อเสนอแนะสำหรับการต่อยอด",
      sequence: 5,
      isSequentialPrerequisite: true,
      prerequisiteTaskId: ch4.id,
      requiresTopicDefense: true,
      reviewTier: 2,
    },
  });

  // TK2 Task (18 weeks)
  await prisma.deliverableTask.create({
    data: {
      categoryId: catTkForms.id,
      code: "TK2",
      title: "แบบฟอร์ม ทค.2 (แบบรายงานความก้าวหน้าโครงงาน)",
      description: "รายงานความก้าวหน้ารายสัปดาห์ (18 สัปดาห์) ตรวจ 2 ด่าน",
      sequence: 1,
      isSequentialPrerequisite: false,
      requiresTopicDefense: true,
      reviewTier: 2,
    },
  });

  // Appendix Tasks
  await prisma.deliverableTask.createMany({
    data: [
      {
        categoryId: catAppendix.id,
        code: "APP_ABSTRACT_TH",
        title: "บทคัดย่อ (ภาษาไทย)",
        sequence: 1,
        requiresTopicDefense: true,
        reviewTier: 2,
      },
      {
        categoryId: catAppendix.id,
        code: "APP_ABSTRACT_EN",
        title: "Abstract (English)",
        sequence: 2,
        requiresTopicDefense: true,
        reviewTier: 2,
      },
      {
        categoryId: catAppendix.id,
        code: "APP_PREFACE",
        title: "คำนำและสารบัญ",
        sequence: 3,
        requiresTopicDefense: true,
        reviewTier: 2,
      },
      {
        categoryId: catAppendix.id,
        code: "APP_BIBLIO",
        title: "บรรณานุกรม (Bibliography)",
        sequence: 4,
        requiresTopicDefense: true,
        reviewTier: 2,
      },
      {
        categoryId: catAppendix.id,
        code: "APP_APPENDIX",
        title: "ภาคผนวก (Appendix)",
        sequence: 5,
        requiresTopicDefense: true,
        reviewTier: 2,
      },
      {
        categoryId: catAppendix.id,
        code: "APP_VITA",
        title: "ประวัติผู้จัดทำ",
        sequence: 6,
        requiresTopicDefense: true,
        reviewTier: 2,
      },
    ],
  });

  console.log("👥 4. Seeding Users (Admin, Instructor, 4 Advisors, 8 Students)...");
  // Admin
  await prisma.user.create({
    data: {
      username: "admin",
      password: "password123",
      name: "นายสมศักดิ์ ผู้ดูแลระบบ",
      role: "ADMIN",
      email: "admin@university.ac.th",
    },
  });

  // Course Instructor
  const instructor = await prisma.user.create({
    data: {
      username: "instructor",
      password: "password123",
      name: "ผศ.ดร.วิโรจน์ เลิศปัญญา",
      role: "INSTRUCTOR",
      email: "wirote@university.ac.th",
    },
  });

  // 4 Advisors
  await prisma.user.createMany({
    data: [
      {
        username: "advisor1",
        password: "password123",
        name: "รศ.ดร.กานต์ นพคุณ",
        role: "ADVISOR",
        email: "karn@university.ac.th",
        expertise: "Internet of Things (IoT), Embedded Systems, Cloud Computing, Smart Hardware",
        bio: "เชี่ยวชาญการประยุกต์ใช้เซนเซอร์ ฮาร์ดแวร์อัจฉริยะ และการเชื่อมต่อคลาวด์สำหรับอุตสาหกรรม",
      },
      {
        username: "advisor2",
        password: "password123",
        name: "ผศ.ดร.ชิดชนก นภากาศ",
        role: "ADVISOR",
        email: "chidchanok@university.ac.th",
        expertise: "Artificial Intelligence (AI), Computer Vision, Deep Learning, Image Processing",
        bio: "วิจัยด้านโมเดลตรวจจับวัตถุ การวิเคราะห์ภาพถ่ายทางการเกษตรและการแพทย์ด้วยโครงข่ายประสาทเทียม",
      },
      {
        username: "advisor3",
        password: "password123",
        name: "อาจารย์ ดร.ปิยะ สุขสม",
        role: "ADVISOR",
        email: "piya@university.ac.th",
        expertise: "Fullstack Web & Mobile Development, DevOps, Microservices, Software Architecture",
        bio: "เชี่ยวชาญสถาปัตยกรรมซอฟต์แวร์สมัยใหม่ Next.js, Node.js, Kubernetes และระบบกระจายงาน",
      },
      {
        username: "advisor4",
        password: "password123",
        name: "ผศ.มนตรี พิทักษ์ธรรม",
        role: "ADVISOR",
        email: "montree@university.ac.th",
        expertise: "Cybersecurity, Network Security, Blockchain, Cryptography",
        bio: "เชี่ยวชาญการรักษาความปลอดภัยเครือข่าย การเข้ารหัสลับ และการพัฒนาแอปพลิเคชันบล็อกเชน",
      },
    ],
  });

  // 8 Students (All starting with NO groups!)
  const studentData = [
    { username: "65010001", name: "นายธนภัทร สุขสมบูรณ์", code: "65010001" },
    { username: "65010002", name: "นางสาวกานดา นวลจันทร์", code: "65010002" },
    { username: "65010003", name: "นายปรัชญา วิริยะ", code: "65010003" },
    { username: "65010004", name: "นางสาวมินตรา โชคดี", code: "65010004" },
    { username: "65010005", name: "นายวรเมธ คงเจริญ", code: "65010005" },
    { username: "65010006", name: "นางสาวศิริพร บุญตา", code: "65010006" },
    { username: "65010007", name: "นายชัยวัฒน์ เก่งกล้า", code: "65010007" },
    { username: "65010008", name: "นางสาวณิชา รุ่งเรือง", code: "65010008" },
  ];

  for (const s of studentData) {
    await prisma.user.create({
      data: {
        username: s.username,
        password: "password123",
        name: s.name,
        role: "STUDENT",
        studentCode: s.code,
        email: `${s.username}@student.ac.th`,
      },
    });
  }

  console.log("📢 5. Seeding Sample Announcements & Exam Schedule...");
  await prisma.announcement.createMany({
    data: [
      {
        title: "ยินดีต้อนรับสู่ภาคเรียนที่ 1/2569 วิชาโครงงานนักศึกษา",
        content:
          "ขอให้นักศึกษาทุกคนดำเนินการจัดตั้งกลุ่ม (เดี่ยวหรือกลุ่ม) และพิมพ์ร่างแบบฟอร์ม ทค.1 ไปพบอาจารย์ผู้เชี่ยวชาญตัวจริงเพื่อขอลายเซ็นยอมรับเป็นที่ปรึกษาก่อนยื่นในระบบ",
        isPinned: true,
        authorId: instructor.id,
      },
      {
        title: "กำหนดการสอบนำเสนอหัวข้อโครงงาน (Topic Defense)",
        content:
          "การสอบนำเสนอหัวข้อจะจัดขึ้นตามวันเวลาที่อาจารย์นัดหมายในตารางสอบ ขอให้นักศึกษาที่มีที่ปรึกษาแล้วเตรียมสไลด์นำเสนอ 10 นาที",
        isPinned: false,
        authorId: instructor.id,
      },
    ],
  });

  await prisma.examSchedule.create({
    data: {
      title: "สอบนำเสนอหัวข้อโครงงาน (Topic Defense) รอบที่ 1",
      examType: "TOPIC_DEFENSE",
      examDate: addDays(new Date(), 7),
      location: "ห้องบรรยาย 301 อาคารเทคโนโลยีสารสนเทศ",
      description: "นำเสนอสไลด์ 10 นาที ตอบข้อซักถามคณะกรรมการ 5 นาที",
    },
  });

  console.log("✨ Clean seed completed successfully! All students have ZERO groups.");
  console.log("👉 You can now test group creation, solo/team, leaving group, advisor requests from step 1 completely fresh!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

