// Clean Slate Seeder for Student Project Management System (Phase 1)
// Resets the system with 17 users (PVC/PVS x 4 majors), active AcademicTerm, 5 CourseTracks (18w / 15w), and ZERO groups!
import { PrismaClient } from "@prisma/client";
import { createClient } from "@supabase/supabase-js";
import { addDays, subDays, startOfWeek } from "date-fns";
import bcrypt from "bcryptjs";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";

function loadLocalEnvFile() {
  const envFile = path.join(process.cwd(), ".env");
  const proc = process as NodeJS.Process & { loadEnvFile?: (filePath?: string) => void };
  if (typeof proc.loadEnvFile === "function") {
    try {
      proc.loadEnvFile(envFile);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
        console.warn("Could not load .env via process.loadEnvFile");
      }
    }
    return;
  }

  try {
    const content = fsSync.readFileSync(envFile, "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eqIdx = line.indexOf("=");
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim();
      if (process.env[key] !== undefined) continue;
      const val = line.slice(eqIdx + 1).trim().replace(/^(['"])(.*)\1$/, "$2");
      process.env[key] = val;
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
      console.warn("Could not parse .env file");
    }
  }
}

loadLocalEnvFile();

const prisma = new PrismaClient();

async function main() {
  console.log("🧹 1. Cleaning database & all project data...");
  const verifiedAt = new Date();
  await prisma.loginAttempt.deleteMany();
  await prisma.emailOtpVerification.deleteMany();
  await prisma.assignmentSlotItem.deleteMany();
  await prisma.assignmentSubmission.deleteMany();
  await prisma.assignmentSlot.deleteMany();
  await prisma.courseAssignment.deleteMany();
  await prisma.defenseCommitteeReview.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.announcement.deleteMany();
  await prisma.examSchedule.deleteMany();
  await prisma.feedback.deleteMany();
  await prisma.submission.deleteMany();
  await prisma.topicDefense.deleteMany();
  await prisma.groupMember.deleteMany();
  await prisma.projectGroup.deleteMany();
  await prisma.deliverableTask.updateMany({ data: { prerequisiteTaskId: null } });
  await prisma.deliverableTask.deleteMany();
  await prisma.taskCategory.deleteMany();
  await prisma.weeklyTk2Schedule.deleteMany();
  await prisma.courseTrack.deleteMany();
  await prisma.academicTerm.deleteMany();
  await prisma.user.deleteMany();

  // Clean Supabase Cloud Storage bucket 'submissions' only when using Supabase storage driver
  const isLocalStorage = process.env.STORAGE_DRIVER === "local";
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

  if (isLocalStorage) {
    console.log("⏭️ Skipping Supabase Cloud Storage cleanup (STORAGE_DRIVER=local)");
  } else if (supabaseUrl && supabaseKey) {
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

  // Clean local upload folders (including nested group subdirectories in public/submissions)
  for (const dirName of ["uploads", path.join("public", "uploads"), path.join("public", "submissions")]) {
    try {
      const uploadDir = path.join(process.cwd(), dirName);
      const entries = await fs.readdir(uploadDir);
      for (const entry of entries) {
        if (entry !== ".gitkeep") {
          await fs.rm(path.join(uploadDir, entry), { recursive: true, force: true });
        }
      }
      console.log(`🧹 Cleaned ${dirName} directory successfully!`);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
        console.warn(`Could not clean ${dirName} directory:`, err);
      }
    }
  }

  console.log("👥 2. Seeding 17 Test Users (Admin, 5 Track Instructors [1 Dept Head], 3 Advisors/Experts, 8 Students)...");
  const defaultPasswordHash = await bcrypt.hash("password123", 10);

  await prisma.user.create({
    data: {
      username: "admin",
      password: defaultPasswordHash,
      name: "นายสมศักดิ์ ผู้ดูแลระบบ",
      role: "ADMIN",
      isAdmin: true,
      email: "admin@college.ac.th",
    },
  });

  const instPvc = await prisma.user.create({
    data: {
      username: "inst_pvc",
      password: defaultPasswordHash,
      name: "ครูวิโรจน์ ประจำวิชา ปวช.",
      role: "INSTRUCTOR",
      email: "inst_pvc@college.ac.th",
    },
  });

  const instProg = await prisma.user.create({
    data: {
      username: "inst_prog",
      password: defaultPasswordHash,
      name: "นายชวินทร์ พลหาญ",
      role: "INSTRUCTOR",
      isDepartmentHead: true,
      email: "inst_prog@college.ac.th",
    },
  });

  const instNet = await prisma.user.create({
    data: {
      username: "inst_net",
      password: defaultPasswordHash,
      name: "ครูสมชาย ฝ่ายเครือข่าย",
      role: "INSTRUCTOR",
      email: "inst_net@college.ac.th",
    },
  });

  const instGame = await prisma.user.create({
    data: {
      username: "inst_game",
      password: defaultPasswordHash,
      name: "ครูนฤมล เกมและสื่อดิจิทัล",
      role: "INSTRUCTOR",
      email: "inst_game@college.ac.th",
    },
  });

  const instTech = await prisma.user.create({
    data: {
      username: "inst_tech",
      password: defaultPasswordHash,
      name: "ครูประสิทธิ์ เทคโนโลยีคอมพิวเตอร์",
      role: "INSTRUCTOR",
      email: "inst_tech@college.ac.th",
    },
  });

  await prisma.user.createMany({
    data: [
      {
        username: "teacher1",
        password: defaultPasswordHash,
        name: "นายสุภภณ สวาสดิพันธ์",
        role: "ADVISOR",
        email: "teacher1@college.ac.th",
        expertise: "Web Application, Database Systems, Cloud Computing",
        bio: "ที่ปรึกษาโครงงานสายซอฟต์แวร์และฐานข้อมูล รับได้ทั้งระดับ ปวช. และ ปวส.",
      },
      {
        username: "teacher2",
        password: defaultPasswordHash,
        name: "รศ.ดร.กานต์ นพคุณ",
        role: "ADVISOR",
        email: "teacher2@college.ac.th",
        expertise: "Internet of Things (IoT), Network, Embedded Systems",
        bio: "เชี่ยวชาญการประยุกต์ใช้เซนเซอร์ ฮาร์ดแวร์อัจฉริยะ และระบบเครือข่าย",
      },
      {
        username: "teacher3",
        password: defaultPasswordHash,
        name: "ผศ.ดร.ชิดชนก นภากาศ",
        role: "ADVISOR",
        email: "teacher3@college.ac.th",
        expertise: "Artificial Intelligence (AI), Game Dev, Multimedia",
        bio: "เชี่ยวชาญปัญญาประดิษฐ์ การพัฒนาเกม 3 มิติ และสื่อประสมดิจิทัล",
      },
    ],
  });

  const studentData = [
    { username: "pvc01", name: "นายธนภัทร สุขสมบูรณ์", code: "68219091001", entryYear: "68", classroom: "1", level: "PVC", major: "PVC_ALL" },
    { username: "pvc02", name: "นางสาวกานดา นวลจันทร์", code: "68219091002", entryYear: "68", classroom: "1", level: "PVC", major: "PVC_ALL" },
    { username: "pvs_prog01", name: "นายกิตติพงศ์ ใจดี", code: "68319033001", entryYear: "68", classroom: "3", level: "PVS", major: "PVS_PROG" },
    { username: "pvs_prog02", name: "นางสาวมินตรา โชคดี", code: "68319033002", entryYear: "68", classroom: "3", level: "PVS", major: "PVS_PROG" },
    { username: "pvs_net01", name: "นายวรเมธ คงเจริญ", code: "68319081001", entryYear: "68", classroom: "1", level: "PVS", major: "PVS_NET" },
    { username: "pvs_net02", name: "นางสาวศิริพร บุญตา", code: "68319081002", entryYear: "68", classroom: "1", level: "PVS", major: "PVS_NET" },
    { username: "pvs_game01", name: "นายชัยวัฒน์ เก่งกล้า", code: "68319051001", entryYear: "68", classroom: "1", level: "PVS", major: "PVS_GAME" },
    { username: "pvs_tech01", name: "นางสาวณิชา รุ่งเรือง", code: "68319011001", entryYear: "68", classroom: "1", level: "PVS", major: "PVS_TECH" },
  ];

  for (const s of studentData) {
    await prisma.user.create({
      data: {
        username: s.username,
        password: defaultPasswordHash,
        name: s.name,
        role: "STUDENT",
        studentCode: s.code,
        entryYear: s.entryYear,
        classroom: s.classroom,
        programLevel: s.level,
        majorCode: s.major,
        email: `${s.code}@utc.ac.th`,
        emailVerifiedAt: verifiedAt,
      },
    });
  }

  console.log("📅 3. Seeding Active AcademicTerm, 5 CourseTracks (PVC 18w / 4x PVS 15w) & 78 TK2 Schedules...");
  const today = new Date();
  const currentWeekStart = startOfWeek(today, { weekStartsOn: 1 });
  const semesterStartDate = subDays(currentWeekStart, 21); // Week 4 currently

  const activeTerm = await prisma.academicTerm.create({
    data: {
      academicYear: "2569",
      semester: 1,
      isActive: true,
    },
  });

  const trackDefs = [
    {
      code: "PVC_ALL",
      level: "PVC",
      majorName: "เทคโนโลยีคอมพิวเตอร์ (ปวช.)",
      curriculumCode: "21909",
      joinCode: "k7M2q9R4",
      totalWeeks: 18,
      defenseSchedulingMode: "STUDENT_BOOKING",
      instructorId: instPvc.id,
    },
    {
      code: "PVS_PROG",
      level: "PVS",
      majorName: "โปรแกรมเมอร์",
      curriculumCode: "31903",
      joinCode: "r4N8w2P6",
      totalWeeks: 15,
      defenseSchedulingMode: "STUDENT_BOOKING",
      instructorId: instProg.id,
    },
    {
      code: "PVS_NET",
      level: "PVS",
      majorName: "เครือข่าย",
      curriculumCode: "31908",
      joinCode: "h9T3v5X7",
      totalWeeks: 15,
      defenseSchedulingMode: "STUDENT_BOOKING",
      instructorId: instNet.id,
    },
    {
      code: "PVS_GAME",
      level: "PVS",
      majorName: "เกมและแอนิเมชัน",
      curriculumCode: "31905",
      joinCode: "m6C4b8Y2",
      totalWeeks: 15,
      defenseSchedulingMode: "STUDENT_BOOKING",
      instructorId: instGame.id,
    },
    {
      code: "PVS_TECH",
      level: "PVS",
      majorName: "เทคโนโลยีสารสนเทศ",
      curriculumCode: "31901",
      joinCode: "d3F9j4K8",
      totalWeeks: 15,
      defenseSchedulingMode: "STUDENT_BOOKING",
      instructorId: instTech.id,
    },
  ];

  for (const td of trackDefs) {
    const track = await prisma.courseTrack.create({
      data: {
        termId: activeTerm.id,
        code: td.code,
        level: td.level,
        majorName: td.majorName,
        curriculumCode: td.curriculumCode,
        joinCode: td.joinCode,
        isRegistrationOpen: true,
        totalWeeks: td.totalWeeks,
        startDate: semesterStartDate,
        defenseSchedulingMode: td.defenseSchedulingMode,
        instructorId: td.instructorId,
      },
    });

    await prisma.user.updateMany({
      where: { role: "STUDENT", majorCode: td.code },
      data: { enrolledTrackId: track.id },
    });

    for (let w = 1; w <= td.totalWeeks; w++) {
      const start = addDays(semesterStartDate, (w - 1) * 7);
      const end = addDays(start, 6);
      end.setHours(23, 59, 59, 999);
      await prisma.weeklyTk2Schedule.create({
        data: {
          trackId: track.id,
          weekNumber: w,
          title: `สัปดาห์ที่ ${w}`,
          startDate: start,
          endDate: end,
        },
      });
    }
  }

  console.log("📚 4. Seeding Categories & Deliverable Tasks...");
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
      title: "บทที่ 3: วิธีการดำเนินงานและออกแบบระบบ",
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

  const ch5 = await prisma.deliverableTask.create({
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

  await prisma.deliverableTask.create({
    data: {
      categoryId: catTkForms.id,
      code: "TK2",
      title: "แบบฟอร์ม ทค.2 (แบบรายงานความก้าวหน้าโครงงาน)",
      description: "รายงานความก้าวหน้ารายสัปดาห์ (ปวช. 18 สัปดาห์ / ปวส. 15 สัปดาห์)",
      sequence: 1,
      isSequentialPrerequisite: false,
      requiresTopicDefense: true,
      reviewTier: 2,
    },
  });

  await prisma.deliverableTask.createMany({
    data: [
      {
        categoryId: catAppendix.id,
        code: "APP_ABSTRACT_TH",
        title: "บทคัดย่อ (ภาษาไทย)",
        sequence: 1,
        isSequentialPrerequisite: true,
        prerequisiteTaskId: ch5.id,
        requiresTopicDefense: true,
        reviewTier: 2,
      },
      {
        categoryId: catAppendix.id,
        code: "APP_ABSTRACT_EN",
        title: "Abstract (English)",
        sequence: 2,
        isSequentialPrerequisite: true,
        prerequisiteTaskId: ch5.id,
        requiresTopicDefense: true,
        reviewTier: 2,
      },
      {
        categoryId: catAppendix.id,
        code: "APP_PREFACE",
        title: "คำนำและสารบัญ",
        sequence: 3,
        isSequentialPrerequisite: true,
        prerequisiteTaskId: ch5.id,
        requiresTopicDefense: true,
        reviewTier: 2,
      },
      {
        categoryId: catAppendix.id,
        code: "APP_BIBLIO",
        title: "บรรณานุกรม (Bibliography)",
        sequence: 4,
        isSequentialPrerequisite: true,
        prerequisiteTaskId: ch5.id,
        requiresTopicDefense: true,
        reviewTier: 2,
      },
      {
        categoryId: catAppendix.id,
        code: "APP_APPENDIX",
        title: "ภาคผนวก ก ข ค ง",
        sequence: 5,
        isSequentialPrerequisite: true,
        prerequisiteTaskId: ch5.id,
        requiresTopicDefense: true,
        reviewTier: 2,
      },
      {
        categoryId: catAppendix.id,
        code: "APP_VITA",
        title: "ประวัติผู้จัดทำ",
        sequence: 6,
        isSequentialPrerequisite: true,
        prerequisiteTaskId: ch5.id,
        requiresTopicDefense: true,
        reviewTier: 2,
      },
    ],
  });

  console.log("📢 5. Seeding Sample Announcements & Exam Schedule...");
  await prisma.announcement.createMany({
    data: [
      {
        title: "ยินดีต้อนรับสู่ภาคเรียนที่ 1/2569 วิชาโครงงานนักศึกษา (ปวช. 18 สัปดาห์ / ปวส. 15 สัปดาห์)",
        content:
          "ขอให้นักศึกษาจัดตั้งกลุ่ม (อยู่ในระดับชั้นเดียวกัน ข้ามสาขาได้) และเลือกอาจารย์ที่ปรึกษา (ไม่สามารถเลือกอาจารย์ประจำวิชาได้)",
        isPinned: true,
        authorId: instProg.id,
      },
      {
        title: "กำหนดการสอบนำเสนอหัวข้อโครงงาน (Topic Defense)",
        content:
          "การสอบนำเสนอหัวข้อจะดำเนินการตามโหมดนัดสอบของแต่ละสาขางาน ขอให้นักศึกษาติดตามในเมนู การสอบนำเสนอหัวข้อ",
        isPinned: false,
        authorId: instProg.id,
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

  console.log("✨ Clean seed completed successfully! All 8 students have ZERO groups.");
  console.log("👉 Ready for fresh end-to-end testing across PVC (18w) & PVS (15w x 4 majors)!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
