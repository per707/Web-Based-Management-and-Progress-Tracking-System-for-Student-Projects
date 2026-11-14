// Database Seeder for Student Project Management System
import { PrismaClient } from "@prisma/client";
import { addDays, subDays, startOfWeek } from "date-fns";

const prisma = new PrismaClient();

async function main() {
  console.log("Cleaning database...");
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

  console.log("Seeding Semester & TK2 Schedules...");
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

  const weeklySchedules: any[] = [];
  for (let i = 1; i <= 18; i++) {
    const start = addDays(semesterStartDate, (i - 1) * 7);
    const end = addDays(start, 6);
    end.setHours(23, 59, 59, 999);

    const sched = await prisma.weeklyTk2Schedule.create({
      data: {
        weekNumber: i,
        title: `สัปดาห์ที่ ${i}`,
        startDate: start,
        endDate: end,
      },
    });
    weeklySchedules.push(sched);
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

  // Create Chapters 1 - 5 with Sequential Prerequisite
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

  // Deliverable for TK2
  const tk2Task = await prisma.deliverableTask.create({
    data: {
      categoryId: catTkForms.id,
      code: "TK2",
      title: "ทค.2: รายงานความก้าวหน้ารายสัปดาห์ (18 สัปดาห์)",
      description: "แบบรายงานความก้าวหน้าโครงงาน จัดส่งแยกเป็นรายสัปดาห์เฉพาะสัปดาห์ปัจจุบัน",
      sequence: 6,
      isSequentialPrerequisite: false,
      requiresTopicDefense: true,
      reviewTier: 2,
    },
  });

  // Appendix tasks (prerequisite is ch5)
  await prisma.deliverableTask.create({
    data: {
      categoryId: catAppendix.id,
      code: "FRONT_MATTER",
      title: "ส่วนประกอบตอนต้น (คำนำ/สารบัญ/บทคัดย่อ ไทย-Eng)",
      description: "หน้าปก คำนำ สารบัญ บทคัดย่อภาษาไทย และบทคัดย่อภาษาอังกฤษ",
      sequence: 7,
      isSequentialPrerequisite: true,
      prerequisiteTaskId: ch5.id,
      requiresTopicDefense: true,
      reviewTier: 2,
    },
  });

  await prisma.deliverableTask.create({
    data: {
      categoryId: catAppendix.id,
      code: "APPENDIX_ALL",
      title: "บรรณานุกรม ภาคผนวก และประวัติผู้จัดทำ",
      description: "บรรณานุกรมอ้างอิง คู่มือการติดตั้ง คู่มือผู้ใช้ และประวัติส่วนตัวผู้จัดทำ",
      sequence: 8,
      isSequentialPrerequisite: true,
      prerequisiteTaskId: ch5.id,
      requiresTopicDefense: true,
      reviewTier: 2,
    },
  });

  console.log("Seeding Users...");
  const admin = await prisma.user.create({
    data: {
      username: "admin",
      password: "password123",
      name: "ดร.มานพ สถิตย์",
      role: "ADMIN",
      email: "admin@university.ac.th",
    },
  });

  const instructor = await prisma.user.create({
    data: {
      username: "instructor",
      password: "password123",
      name: "ผศ.ดร.วิโรจน์ เลิศปัญญา",
      role: "INSTRUCTOR",
      email: "wirote@university.ac.th",
    },
  });

  const advisor1 = await prisma.user.create({
    data: {
      username: "advisor1",
      password: "password123",
      name: "รศ.ดร.กานต์ นพคุณ",
      role: "ADVISOR",
      email: "karn@university.ac.th",
      expertise: "Internet of Things (IoT), Embedded Systems, Cloud Computing, Smart Hardware",
      bio: "เชี่ยวชาญการประยุกต์ใช้เซนเซอร์ ฮาร์ดแวร์อัจฉริยะ และการเชื่อมต่อคลาวด์สำหรับอุตสาหกรรม",
    },
  });

  const advisor2 = await prisma.user.create({
    data: {
      username: "advisor2",
      password: "password123",
      name: "ผศ.ดร.ชิดชนก นภากาศ",
      role: "ADVISOR",
      email: "chidchanok@university.ac.th",
      expertise: "Artificial Intelligence (AI), Computer Vision, Deep Learning, Image Processing",
      bio: "วิจัยด้านโมเดลตรวจจับวัตถุ การวิเคราะห์ภาพถ่ายทางการเกษตรและการแพทย์ด้วยโครงข่ายประสาทเทียม",
    },
  });

  // Students
  const std1 = await prisma.user.create({
    data: {
      username: "65010001",
      password: "password123",
      name: "นายธนภัทร สุขสมบูรณ์",
      role: "STUDENT",
      studentCode: "65010001",
      email: "65010001@student.ac.th",
    },
  });

  const std2 = await prisma.user.create({
    data: {
      username: "65010002",
      password: "password123",
      name: "นางสาวกานดา นวลจันทร์",
      role: "STUDENT",
      studentCode: "65010002",
      email: "65010002@student.ac.th",
    },
  });

  const std3 = await prisma.user.create({
    data: {
      username: "65010003",
      password: "password123",
      name: "นายปรัชญา วิริยะ",
      role: "STUDENT",
      studentCode: "65010003",
      email: "65010003@student.ac.th",
    },
  });

  const std4 = await prisma.user.create({
    data: {
      username: "65010004",
      password: "password123",
      name: "นางสาวมินตรา โชคดี",
      role: "STUDENT",
      studentCode: "65010004",
      email: "65010004@student.ac.th",
    },
  });

  const std5 = await prisma.user.create({
    data: {
      username: "65010005",
      password: "password123",
      name: "นายวรเมธ คงเจริญ",
      role: "STUDENT",
      studentCode: "65010005",
      email: "65010005@student.ac.th",
    },
  });

  console.log("Seeding Project Groups & Workflow states...");
  // Group 1: Passed Topic Defense, Chapter 1 Approved, Chapter 2 Under Review (Tier 1)
  const group1 = await prisma.projectGroup.create({
    data: {
      projectCode: "PRJ-2569-001",
      titleTh: "ระบบบริหารจัดการคลังสินค้าอัจฉริยะด้วยเทคโนโลยี IoT และ Cloud",
      titleEn: "Smart Warehouse Management System using IoT and Cloud Computing",
      status: "TOPIC_DEFENSE_PASSED",
      isLocked: true,
      advisorId: advisor1.id,
      members: {
        create: [
          { userId: std1.id, roleInGroup: "LEADER", status: "ACCEPTED" },
          { userId: std2.id, roleInGroup: "MEMBER", status: "ACCEPTED" },
        ],
      },
      topicDefense: {
        create: {
          status: "PASSED",
          scheduledDate: subDays(new Date(), 14),
          room: "ห้องประชุม 401 อาคารเทคโนโลยีสารสนเทศ",
          examNote: "หัวข้อมีความน่าสนใจและเป็นประโยชน์ อนุมัติให้ดำเนินการต่อได้",
          examinedAt: subDays(new Date(), 14),
        },
      },
    },
  });

  // Chapter 1 Submission (Fully Approved)
  const subCh1 = await prisma.submission.create({
    data: {
      groupId: group1.id,
      taskId: ch1.id,
      fileName: "PRJ001_Chapter1_Final.pdf",
      filePath: "/uploads/PRJ001_Chapter1_Final.pdf",
      fileSize: 2450000,
      fileType: "application/pdf",
      submittedById: std1.id,
      submittedAt: subDays(new Date(), 10),
      status: "APPROVED",
      weekNumber: 0,
    },
  });

  await prisma.feedback.createMany({
    data: [
      {
        submissionId: subCh1.id,
        reviewerId: advisor1.id,
        reviewerTier: 1,
        action: "APPROVE",
        comment: "เนื้อหาบทนำและวัตถุประสงค์ชัดเจนดีมาก ผ่านด่าน 1 ส่งต่อให้อาจารย์ประจำวิชาได้",
        createdAt: subDays(new Date(), 9),
      },
      {
        submissionId: subCh1.id,
        reviewerId: instructor.id,
        reviewerTier: 2,
        action: "APPROVE",
        comment: "อนุมัติผ่านสมบูรณ์ ขอบเขตงานสอดคล้องกับเกณฑ์หลักสูตร ปลดล็อกบทที่ 2",
        createdAt: subDays(new Date(), 8),
      },
    ],
  });

  // Chapter 2 Submission (Waiting for advisor1)
  const subCh2 = await prisma.submission.create({
    data: {
      groupId: group1.id,
      taskId: ch2.id,
      fileName: "PRJ001_Chapter2_DraftRev1.pdf",
      filePath: "/uploads/PRJ001_Chapter2_DraftRev1.pdf",
      fileSize: 3120000,
      fileType: "application/pdf",
      submittedById: std2.id,
      submittedAt: subDays(new Date(), 2),
      status: "SUBMITTED_TIER1",
      weekNumber: 0,
    },
  });

  await prisma.feedback.create({
    data: {
      submissionId: subCh2.id,
      reviewerId: advisor1.id,
      reviewerTier: 1,
      action: "REQUEST_CHANGES",
      comment: "เพิ่มวรรณกรรมที่เกี่ยวกับโปรโตคอล MQTT ในระบบคลังสินค้าอย่างน้อย 3 เรื่อง แล้วอัปโหลดส่งทับใหม่",
      createdAt: subDays(new Date(), 4),
    },
  });

  // TK2 Submissions for Group 1
  const subTk2W1 = await prisma.submission.create({
    data: {
      groupId: group1.id,
      taskId: tk2Task.id,
      weekNumber: 1,
      weeklyScheduleId: weeklySchedules[0].id,
      fileName: "TK2_Week1_Group1.pdf",
      filePath: "/uploads/TK2_Week1_Group1.pdf",
      fileSize: 850000,
      fileType: "application/pdf",
      submittedById: std1.id,
      submittedAt: subDays(new Date(), 18),
      status: "APPROVED",
    },
  });

  await prisma.feedback.create({
    data: {
      submissionId: subTk2W1.id,
      reviewerId: advisor1.id,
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
      weeklyScheduleId: weeklySchedules[1].id,
      fileName: "TK2_Week2_Group1.pdf",
      filePath: "/uploads/TK2_Week2_Group1.pdf",
      fileSize: 920000,
      fileType: "application/pdf",
      submittedById: std2.id,
      submittedAt: subDays(new Date(), 11),
      status: "APPROVED",
    },
  });

  // Group 2: Topic defense scheduled, not yet passed (Submissions locked!)
  await prisma.projectGroup.create({
    data: {
      projectCode: "PRJ-2569-002",
      titleTh: "แอปพลิเคชันตรวจจับและวินิจฉัยโรคพืชด้วยโครงข่ายประสาทเทียมแบบคอนโวลูชัน",
      titleEn: "Plant Disease Detection and Diagnosis Application Using Convolutional Neural Networks",
      status: "TOPIC_DEFENSE_SCHEDULED",
      isLocked: true,
      advisorId: advisor2.id,
      members: {
        create: [
          { userId: std3.id, roleInGroup: "LEADER", status: "ACCEPTED" },
          { userId: std4.id, roleInGroup: "MEMBER", status: "ACCEPTED" },
        ],
      },
      topicDefense: {
        create: {
          status: "SCHEDULED",
          scheduledDate: addDays(new Date(), 3),
          room: "ห้องบรรยาย 302 อาคารเรียนรวม",
          examNote: "รอนำเสนอตามตารางสอบหัวข้อ",
        },
      },
    },
  });

  // Group 3: PENDING ADVISOR REQUEST! (Student 65010005 requested advisor1)
  await prisma.projectGroup.create({
    data: {
      projectCode: "PRJ-2569-003",
      titleTh: "ระบบตรวจวัดและแจ้งเตือนคุณภาพอากาศอัจฉริยะ (Smart Air Quality Monitoring)",
      titleEn: "Smart Air Quality Monitoring and Alert System",
      status: "PENDING_ADVISOR",
      isLocked: false,
      advisorId: advisor1.id,
      members: {
        create: [
          { userId: std5.id, roleInGroup: "LEADER", status: "ACCEPTED" },
        ],
      },
    },
  });

  // Announcements
  await prisma.announcement.createMany({
    data: [
      {
        title: "กำหนดการส่งรายงานความก้าวหน้า ทค.2 ประจำภาคเรียนที่ 1/2569",
        content: "ขอให้นักศึกษาทุกกลุ่มส่งแบบรายงาน ทค.2 ผ่านระบบภายในทุกวันอาทิตย์ เวลา 23:59 น. ของแต่ละสัปดาห์ หากเลยกำหนดเวลาระบบจะปิดรับทันทีและถือว่าขาดส่งของสัปดาห์นั้น",
        authorId: instructor.id,
        isPinned: true,
      },
      {
        title: "แจ้งการไม่อยู่ห้องพักอาจารย์ วันที่ 12-14 พ.ย. 2569",
        content: "เนื่องจากอาจารย์ติดภารกิจประชุมวิชาการภายนอกสถาบัน หากนักศึกษามีข้อสงสัยสามารถติดต่อผ่านช่องทางอีเมล",
        authorId: instructor.id,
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
        description: "สำหรับกลุ่มที่มีอาจารย์ที่ปรึกษากดยอมรับในระบบเรียบร้อยแล้วเท่านั้น",
      },
      {
        title: "การสอบนำเสนอโครงการฉบับสมบูรณ์ (Final Project Defense)",
        examType: "FINAL_DEFENSE",
        examDate: addDays(new Date(), 70),
        location: "ห้องประชุมวิชาการ 1 และ 2",
        description: "สำหรับกลุ่มที่เอกสารบทที่ 1–5 และส่วนประกอบเล่มผ่านการอนุมัติสมบูรณ์แล้ว",
      },
    ],
  });

  // Notifications
  await prisma.notification.createMany({
    data: [
      {
        userId: advisor1.id,
        title: "มีคำขอเป็นที่ปรึกษาโครงงานใหม่ 🔔",
        message: "กลุ่ม PRJ-2569-003 (ระบบตรวจวัดและแจ้งเตือนคุณภาพอากาศอัจฉริยะ) ได้ยื่นคำขอแต่งตั้งท่านเป็นที่ปรึกษาโครงงาน",
        link: "/advisor/requests",
      },
      {
        userId: std5.id,
        title: "ยื่นคำขอที่ปรึกษาเรียบร้อยแล้ว",
        message: "ท่านได้ยื่นคำขอเลือก รศ.ดร.กานต์ นพคุณ เป็นที่ปรึกษา (กรุณานำแบบร่าง ทค.1 ไปพบอาจารย์ตัวจริง)",
        link: "/group",
      },
      {
        userId: std1.id,
        title: "อาจารย์สั่งแก้ไขงานบทที่ 2",
        message: "รศ.ดร.กานต์ นพคุณ ได้ให้คำแนะนำเพิ่มเติมในบทที่ 2 กรุณาอ่าน Feedback และนำไปแก้ไข",
        link: "/chapters/CH2",
      },
    ],
  });

  console.log("Seeding complete successfully!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
