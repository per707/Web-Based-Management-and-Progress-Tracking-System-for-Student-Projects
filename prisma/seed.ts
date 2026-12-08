// Database Seeder for Student Project Management System (Phase 1: PVC 18w / PVS 15w x 4 Majors + 17 Test Accounts)
import { PrismaClient } from "@prisma/client";
import { addDays, subDays, startOfWeek } from "date-fns";
import bcrypt from "bcryptjs";
import fsSync from "node:fs";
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
  console.log("Cleaning database...");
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

  console.log("Seeding 17 Test Users (1 Admin, 5 Track Instructors [1 Dept Head], 3 Advisors/Experts, 8 Students)...");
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

  // 5 Course Instructors (1 per PVC, 4 per PVS majors; inst_prog is also Department Head)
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

  // 3 Eligible Advisors / Defense Experts (NOT Course Instructors)
  const teacher1 = await prisma.user.create({
    data: {
      username: "teacher1",
      password: defaultPasswordHash,
      name: "นายสุภภณ สวาสดิพันธ์",
      role: "ADVISOR",
      email: "teacher1@college.ac.th",
      expertise: "Web Application, Database Systems, Cloud Computing",
      bio: "ที่ปรึกษาโครงงานสายซอฟต์แวร์และฐานข้อมูล รับได้ทั้งระดับ ปวช. และ ปวส.",
    },
  });

  const teacher2 = await prisma.user.create({
    data: {
      username: "teacher2",
      password: defaultPasswordHash,
      name: "รศ.ดร.กานต์ นพคุณ",
      role: "ADVISOR",
      email: "teacher2@college.ac.th",
      expertise: "Internet of Things (IoT), Network, Embedded Systems",
      bio: "เชี่ยวชาญการประยุกต์ใช้เซนเซอร์ ฮาร์ดแวร์อัจฉริยะ และระบบเครือข่าย",
    },
  });

  const teacher3 = await prisma.user.create({
    data: {
      username: "teacher3",
      password: defaultPasswordHash,
      name: "ผศ.ดร.ชิดชนก นภากาศ",
      role: "ADVISOR",
      email: "teacher3@college.ac.th",
      expertise: "Artificial Intelligence (AI), Game Dev, Multimedia",
      bio: "เชี่ยวชาญปัญญาประดิษฐ์ การพัฒนาเกม 3 มิติ และสื่อประสมดิจิทัล",
    },
  });

  // 8 Students: 2 PVC + 6 PVS across 4 majors (11-digit MOE IDs)
  const pvc01 = await prisma.user.create({
    data: {
      username: "pvc01",
      password: defaultPasswordHash,
      name: "นายธนภัทร สุขสมบูรณ์",
      role: "STUDENT",
      studentCode: "68219091001",
      entryYear: "68",
      classroom: "1",
      programLevel: "PVC",
      majorCode: "PVC_ALL",
      email: "68219091001@utc.ac.th",
      emailVerifiedAt: verifiedAt,
    },
  });

  const pvc02 = await prisma.user.create({
    data: {
      username: "pvc02",
      password: defaultPasswordHash,
      name: "นางสาวกานดา นวลจันทร์",
      role: "STUDENT",
      studentCode: "68219091002",
      entryYear: "68",
      classroom: "1",
      programLevel: "PVC",
      majorCode: "PVC_ALL",
      email: "68219091002@utc.ac.th",
      emailVerifiedAt: verifiedAt,
    },
  });

  const pvsProg01 = await prisma.user.create({
    data: {
      username: "pvs_prog01",
      password: defaultPasswordHash,
      name: "นายกิตติพงศ์ ใจดี",
      role: "STUDENT",
      studentCode: "68319033001",
      entryYear: "68",
      classroom: "3",
      programLevel: "PVS",
      majorCode: "PVS_PROG",
      email: "68319033001@utc.ac.th",
      emailVerifiedAt: verifiedAt,
    },
  });

  await prisma.user.create({
    data: {
      username: "pvs_prog02",
      password: defaultPasswordHash,
      name: "นางสาวมินตรา โชคดี",
      role: "STUDENT",
      studentCode: "68319033002",
      entryYear: "68",
      classroom: "3",
      programLevel: "PVS",
      majorCode: "PVS_PROG",
      email: "68319033002@utc.ac.th",
      emailVerifiedAt: verifiedAt,
    },
  });

  const pvsNet01 = await prisma.user.create({
    data: {
      username: "pvs_net01",
      password: defaultPasswordHash,
      name: "นายวรเมธ คงเจริญ",
      role: "STUDENT",
      studentCode: "68319081001",
      entryYear: "68",
      classroom: "1",
      programLevel: "PVS",
      majorCode: "PVS_NET",
      email: "68319081001@utc.ac.th",
      emailVerifiedAt: verifiedAt,
    },
  });

  const pvsNet02 = await prisma.user.create({
    data: {
      username: "pvs_net02",
      password: defaultPasswordHash,
      name: "นางสาวศิริพร บุญตา",
      role: "STUDENT",
      studentCode: "68319081002",
      entryYear: "68",
      classroom: "1",
      programLevel: "PVS",
      majorCode: "PVS_NET",
      email: "68319081002@utc.ac.th",
      emailVerifiedAt: verifiedAt,
    },
  });

  const pvsGame01 = await prisma.user.create({
    data: {
      username: "pvs_game01",
      password: defaultPasswordHash,
      name: "นายชัยวัฒน์ เก่งกล้า",
      role: "STUDENT",
      studentCode: "68319051001",
      entryYear: "68",
      classroom: "1",
      programLevel: "PVS",
      majorCode: "PVS_GAME",
      email: "68319051001@utc.ac.th",
      emailVerifiedAt: verifiedAt,
    },
  });

  await prisma.user.create({
    data: {
      username: "pvs_tech01",
      password: defaultPasswordHash,
      name: "นางสาวณิชา รุ่งเรือง",
      role: "STUDENT",
      studentCode: "68319011001",
      entryYear: "68",
      classroom: "1",
      programLevel: "PVS",
      majorCode: "PVS_TECH",
      email: "68319011001@utc.ac.th",
      emailVerifiedAt: verifiedAt,
    },
  });

  console.log("Seeding Active AcademicTerm & 5 CourseTracks (PVC 18w + 4x PVS 15w)...");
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

  const createdTracks: Record<string, any> = {};
  const schedulesByTrack: Record<string, any[]> = {};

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
    createdTracks[td.code] = track;

    await prisma.user.updateMany({
      where: { role: "STUDENT", majorCode: td.code },
      data: { enrolledTrackId: track.id },
    });

    const weekRows: any[] = [];
    for (let w = 1; w <= td.totalWeeks; w++) {
      const start = addDays(semesterStartDate, (w - 1) * 7);
      const end = addDays(start, 6);
      end.setHours(23, 59, 59, 999);
      const sched = await prisma.weeklyTk2Schedule.create({
        data: {
          trackId: track.id,
          weekNumber: w,
          title: `สัปดาห์ที่ ${w}`,
          startDate: start,
          endDate: end,
        },
      });
      weekRows.push(sched);
    }
    schedulesByTrack[td.code] = weekRows;
  }

  console.log("Seeding Categories and Deliverable Tasks...");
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
      description: "สถาปัตยกรรมระบบ Use Case, ER-Diagram, Flowchart และการออกแบบ UI/UX",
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
      description: "ผลลัพธ์การพัฒนาระบบ หน้าจอการทำงาน และผลการทดสอบระบบ",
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
      title: "บทที่ 5: สรุปผลการดำเนินงานและข้อเสนอแนะ",
      description: "สรุปการดำเนินงาน ปัญหาอุปสรรค และข้อเสนอแนะสำหรับการต่อยอด",
      sequence: 5,
      isSequentialPrerequisite: true,
      prerequisiteTaskId: ch4.id,
      requiresTopicDefense: true,
      reviewTier: 2,
    },
  });

  const tk2Task = await prisma.deliverableTask.create({
    data: {
      categoryId: catTkForms.id,
      code: "TK2",
      title: "ทค.2: รายงานความก้าวหน้ารายสัปดาห์",
      description: "แบบรายงานความก้าวหน้าโครงงานรายสัปดาห์ (ปวช. 18 สัปดาห์ / ปวส. 15 สัปดาห์)",
      sequence: 6,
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
        sequence: 7,
        isSequentialPrerequisite: false,
        prerequisiteTaskId: null,
        requiresTopicDefense: true,
        reviewTier: 2,
      },
      {
        categoryId: catAppendix.id,
        code: "APP_ABSTRACT_EN",
        title: "Abstract (English)",
        sequence: 8,
        isSequentialPrerequisite: false,
        prerequisiteTaskId: null,
        requiresTopicDefense: true,
        reviewTier: 2,
      },
      {
        categoryId: catAppendix.id,
        code: "APP_PREFACE",
        title: "คำนำและสารบัญ",
        sequence: 9,
        isSequentialPrerequisite: false,
        prerequisiteTaskId: null,
        requiresTopicDefense: true,
        reviewTier: 2,
      },
      {
        categoryId: catAppendix.id,
        code: "APP_BIBLIO",
        title: "บรรณานุกรม (Bibliography)",
        sequence: 10,
        isSequentialPrerequisite: false,
        prerequisiteTaskId: null,
        requiresTopicDefense: true,
        reviewTier: 2,
      },
      {
        categoryId: catAppendix.id,
        code: "APP_APPENDIX",
        title: "ภาคผนวก ก ข ค ง",
        sequence: 11,
        isSequentialPrerequisite: false,
        prerequisiteTaskId: null,
        requiresTopicDefense: true,
        reviewTier: 2,
      },
      {
        categoryId: catAppendix.id,
        code: "APP_VITA",
        title: "ประวัติผู้จัดทำ",
        sequence: 12,
        isSequentialPrerequisite: false,
        prerequisiteTaskId: null,
        requiresTopicDefense: true,
        reviewTier: 2,
      },
    ],
  });

  console.log("Seeding Project Groups across PVC (18w) and PVS (15w + Cross-Major)...");
  // Group 1: PVC_ALL (18 weeks), Passed Topic Defense, CH1 Approved, CH2 Submitted Tier 1
  const pvcTrack = createdTracks["PVC_ALL"];
  const pvcSchedules = schedulesByTrack["PVC_ALL"];

  const group1 = await prisma.projectGroup.create({
    data: {
      projectCode: "PRJ-2569-001",
      titleTh: "ระบบตรวจนับและยืมคืนอุปกรณ์คอมพิวเตอร์ด้วยบาร์โค้ด",
      titleEn: "Computer Equipment Inventory and Borrowing System via Barcode",
      status: "TOPIC_DEFENSE_PASSED",
      isLocked: true,
      termId: activeTerm.id,
      trackId: pvcTrack.id,
      advisorId: teacher1.id,
      members: {
        create: [
          { userId: pvc01.id, roleInGroup: "LEADER", status: "ACCEPTED" },
          { userId: pvc02.id, roleInGroup: "MEMBER", status: "ACCEPTED" },
        ],
      },
      topicDefense: {
        create: {
          tk1Status: "APPROVED",
          tk1SubmittedAt: subDays(new Date(), 20),
          tk1InstructorApprovedAt: subDays(new Date(), 18),
          tk1InstructorApprovedById: instPvc.id,
          tk1InstructorComment: "อนุมัติหัวข้อโครงงานระดับ ปวช. ตามเสนอ",
          tk1DeptHeadApprovedAt: subDays(new Date(), 17),
          tk1DeptHeadApprovedById: instProg.id,
          tk1DeptHeadComment: "เห็นชอบอนุมัติให้ดำเนินการสอบหัวข้อได้",
          tk1Note: "ขออนุมัติพัฒนาซอฟต์แวร์ตรวจนับและยืมคืนอุปกรณ์คอมพิวเตอร์ด้วยบาร์โค้ด",
          status: "PASSED",
          expertId: teacher2.id,
          expertStatus: "ACCEPTED",
          expertRespondedAt: subDays(new Date(), 15),
          scheduledDate: subDays(new Date(), 14),
          room: "ห้องประชุม 401 อาคารเทคโนโลยีสารสนเทศ",
          examNote: "หัวข้อชัดเจนและเหมาะกับระดับ ปวช. อนุมัติให้ดำเนินการต่อได้",
          examinedAt: subDays(new Date(), 14),
        },
      },
    },
  });

  const subCh1 = await prisma.submission.create({
    data: {
      groupId: group1.id,
      taskId: ch1.id,
      fileName: "PRJ001_Chapter1_Final.pdf",
      filePath: "/uploads/PRJ001_Chapter1_Final.pdf",
      fileSize: 2450000,
      fileType: "application/pdf",
      submittedById: pvc01.id,
      submittedAt: subDays(new Date(), 10),
      status: "APPROVED",
      weekNumber: 0,
    },
  });

  await prisma.feedback.createMany({
    data: [
      {
        submissionId: subCh1.id,
        reviewerId: teacher1.id,
        reviewerTier: 1,
        action: "APPROVE",
        comment: "เนื้อหาบทนำและวัตถุประสงค์ชัดเจนดีมาก ผ่านด่าน 1 ส่งต่อให้อาจารย์ประจำวิชาได้",
        createdAt: subDays(new Date(), 9),
      },
      {
        submissionId: subCh1.id,
        reviewerId: instPvc.id,
        reviewerTier: 2,
        action: "APPROVE",
        comment: "อนุมัติผ่านสมบูรณ์ ขอบเขตงานสอดคล้องกับเกณฑ์หลักสูตร ปลดล็อกบทที่ 2",
        createdAt: subDays(new Date(), 8),
      },
    ],
  });

  const subCh2 = await prisma.submission.create({
    data: {
      groupId: group1.id,
      taskId: ch2.id,
      fileName: "PRJ001_Chapter2_DraftRev1.pdf",
      filePath: "/uploads/PRJ001_Chapter2_DraftRev1.pdf",
      fileSize: 3120000,
      fileType: "application/pdf",
      submittedById: pvc02.id,
      submittedAt: subDays(new Date(), 2),
      status: "SUBMITTED_TIER1",
      weekNumber: 0,
    },
  });

  await prisma.feedback.create({
    data: {
      submissionId: subCh2.id,
      reviewerId: teacher1.id,
      reviewerTier: 1,
      action: "REQUEST_CHANGES",
      comment: "เพิ่มทฤษฎีเกี่ยวกับฐานข้อมูลเชิงสัมพันธ์และบาร์โค้ดอีก 2 หัวข้อ แล้วอัปโหลดส่งทับใหม่",
      createdAt: subDays(new Date(), 4),
    },
  });

  const subTk2W1 = await prisma.submission.create({
    data: {
      groupId: group1.id,
      taskId: tk2Task.id,
      weekNumber: 1,
      weeklyScheduleId: pvcSchedules[0].id,
      fileName: "TK2_Week1_Group1.pdf",
      filePath: "/uploads/TK2_Week1_Group1.pdf",
      fileSize: 850000,
      fileType: "application/pdf",
      submittedById: pvc01.id,
      submittedAt: subDays(new Date(), 18),
      status: "APPROVED",
    },
  });

  await prisma.feedback.create({
    data: {
      submissionId: subTk2W1.id,
      reviewerId: teacher1.id,
      reviewerTier: 1,
      action: "APPROVE",
      comment: "วางแผนงานสัปดาห์แรกได้ตรงตามเป้าหมาย",
      createdAt: subDays(new Date(), 17),
    },
  });

  await prisma.submission.create({
    data: {
      groupId: group1.id,
      taskId: tk2Task.id,
      weekNumber: 2,
      weeklyScheduleId: pvcSchedules[1].id,
      fileName: "TK2_Week2_Group1.pdf",
      filePath: "/uploads/TK2_Week2_Group1.pdf",
      fileSize: 920000,
      fileType: "application/pdf",
      submittedById: pvc02.id,
      submittedAt: subDays(new Date(), 11),
      status: "APPROVED",
    },
  });

  // Group 2: PVS Cross-Major Demo! Leader = pvs_prog01 (PVS_PROG), Member = pvs_net01 (PVS_NET)
  // Track inherited from Leader -> PVS_PROG (15 weeks, Instructor = inst_prog who is also Dept Head)
  // TK1 state = PENDING_INSTRUCTOR (lets inst_prog test 1-click Instructor + Dept Head approval!)
  await prisma.projectGroup.create({
    data: {
      projectCode: "PRJ-2569-002",
      titleTh: "ระบบจัดการและติดตามความก้าวหน้าวิชาโครงการผ่านเว็บแอปพลิเคชัน",
      titleEn: "Web-Based Management and Progress Tracking System for Student Projects",
      status: "ADVISOR_ACCEPTED",
      isLocked: true,
      termId: activeTerm.id,
      trackId: createdTracks["PVS_PROG"].id,
      advisorId: teacher2.id,
      members: {
        create: [
          { userId: pvsProg01.id, roleInGroup: "LEADER", status: "ACCEPTED" },
          { userId: pvsNet01.id, roleInGroup: "MEMBER", status: "ACCEPTED" },
        ],
      },
      topicDefense: {
        create: {
          status: "WAITING_TK1",
          tk1Status: "PENDING_INSTRUCTOR",
          tk1SubmittedAt: subDays(new Date(), 1),
          tk1Note:
            "ขออนุมัติพัฒนาเว็บแอปพลิเคชันจัดการและติดตามความก้าวหน้าวิชาโครงการ (กลุ่มข้ามสาขา โปรแกรมเมอร์ + เครือข่าย)",
        },
      },
    },
  });

  // Group 3: PVS_NET (15 weeks) - Pending Advisor approval to teacher3
  await prisma.projectGroup.create({
    data: {
      projectCode: "PRJ-2569-003",
      titleTh: "ระบบตรวจจับความผิดปกติของเครือข่ายภายในแผนกวิชาด้วย Zabbix และ LINE Notify",
      titleEn: "Department Network Monitoring and Alert System using Zabbix",
      status: "PENDING_ADVISOR",
      isLocked: false,
      termId: activeTerm.id,
      trackId: createdTracks["PVS_NET"].id,
      advisorId: teacher3.id,
      members: {
        create: [{ userId: pvsNet02.id, roleInGroup: "LEADER", status: "ACCEPTED" }],
      },
    },
  });

  // Group 4: PVS_GAME (15 weeks, solo pvs_game01) - Instructor (inst_game) approved -> PENDING_DEPT_HEAD!
  // Demonstrates live Dept Head badge (1) on /dept-head/approvals for inst_prog
  await prisma.projectGroup.create({
    data: {
      projectCode: "PRJ-2569-004",
      titleTh: "เกม 3 มิติแนวสืบสวนเพื่อส่งเสริมการเรียนรู้ประวัติศาสตร์ท้องถิ่น",
      titleEn: "3D Investigative Game for Local History Learning",
      status: "ADVISOR_ACCEPTED",
      isLocked: true,
      termId: activeTerm.id,
      trackId: createdTracks["PVS_GAME"].id,
      advisorId: teacher1.id,
      members: {
        create: [{ userId: pvsGame01.id, roleInGroup: "LEADER", status: "ACCEPTED" }],
      },
      topicDefense: {
        create: {
          status: "WAITING_TK1",
          tk1Status: "PENDING_DEPT_HEAD",
          tk1SubmittedAt: subDays(new Date(), 2),
          tk1InstructorApprovedAt: subDays(new Date(), 1),
          tk1InstructorApprovedById: instGame.id,
          tk1InstructorComment:
            "ขอบเขตการออกแบบเกมและกลไก 3D เหมาะสม เห็นควรเสนอหัวหน้าแผนกอนุมัติ",
          tk1Note:
            "ขออนุมัติพัฒนาเกม 3 มิติด้วย Unity พร้อมระบบแบบทดสอบเชิงโต้ตอบสำหรับผู้เรียน",
        },
      },
    },
  });

  // Announcements
  await prisma.announcement.createMany({
    data: [
      {
        title: "กำหนดการส่งรายงานความก้าวหน้า ทค.2 ภาคเรียน 1/2569 (ปวช. 18 สัปดาห์ / ปวส. 15 สัปดาห์)",
        content:
          "ขอให้นักศึกษาส่งแบบรายงาน ทค.2 ผ่านระบบภายในวันอาทิตย์ เวลา 23:59 น. ตามระยะเวลาหลักสูตรของแต่ละระดับชั้น",
        authorId: instProg.id,
        isPinned: true,
      },
      {
        title: "ชี้แจงการจับกลุ่มข้ามสาขางานระดับ ปวส.",
        content:
          "นักศึกษา ปวส. สามารถจับกลุ่มข้ามสาขางานได้ (เช่น โปรแกรมเมอร์ + เครือข่าย) โดยระบบจะยึดอาจารย์ประจำวิชาตามสาขาของหัวหน้ากลุ่มเป็นผู้ตรวจหลัก",
        authorId: instProg.id,
        isPinned: false,
      },
    ],
  });

  // General Exam Schedules
  await prisma.examSchedule.createMany({
    data: [
      {
        title: "การสอบนำเสนอหัวข้อโครงการ (Topic Defense) รอบปกติ",
        examType: "TOPIC_DEFENSE",
        examDate: addDays(new Date(), 5),
        location: "ห้องบรรยายรวม 401 อาคารเทคโนโลยีสารสนเทศ",
        description: "สำหรับกลุ่มที่มีอาจารย์ที่ปรึกษาและอาจารย์ผู้เชี่ยวชาญตอบรับในระบบเรียบร้อยแล้ว",
      },
      {
        title: "การสอบนำเสนอโครงการฉบับสมบูรณ์ (Final Project Defense)",
        examType: "FINAL_DEFENSE",
        examDate: addDays(new Date(), 70),
        location: "ห้องประชุมวิชาการ 1 และ 2",
        description: "สำหรับกลุ่มที่ผ่านบทที่ 1–5 และส่ง ทค.2 ครบถ้วนแล้ว (ยื่นขอผ่าน ทค.3)",
      },
    ],
  });

  // Notifications (Students only; teachers rely on live sidebar queue badges)
  await prisma.notification.createMany({
    data: [
      {
        userId: pvc01.id,
        title: "อาจารย์สั่งแก้ไขงานบทที่ 2",
        message: "นายสุภภณ สวาสดิพันธ์ ได้ให้คำแนะนำเพิ่มเติมในบทที่ 2 กรุณาอ่าน Feedback และนำไปแก้ไข",
        link: "/chapters/CH2",
      },
    ],
  });

  console.log("Seeding complete successfully! (17 users, 5 tracks, 78 weekly schedules, 4 sample groups)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
