// High-Performance Bulk Data Generator for Stress & Volume Testing (50,000+ Rows)
// Run with: npx tsx prisma/seed-bulk.ts

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("==========================================================");
  console.log("🚀 Starting Bulk Mock Data Generator for Volume & Load Testing");
  console.log("==========================================================");

  const startTime = Date.now();

  // 1. Fetch prerequisite tasks and categories
  const tasks = await prisma.deliverableTask.findMany({
    orderBy: { sequence: "asc" },
  });
  console.log(`Found ${tasks.length} deliverable tasks in system.`);

  // 2. Fetch or prepare advisors
  let advisors = await prisma.user.findMany({
    where: { role: "ADVISOR" },
    select: { id: true, name: true },
  });

  if (advisors.length === 0) {
    console.log("No advisors found, creating sample advisor...");
    const adv = await prisma.user.create({
      data: {
        username: "bulk_advisor_01",
        name: "ดร.สมชาย ผู้เชี่ยวชาญ",
        role: "ADVISOR",
        email: "somchai@university.ac.th",
        expertise: "Machine Learning, IoT, Web Systems",
      },
    });
    advisors = [adv];
  }

  // Target: 2,000 Project Groups (1,000 active, 1,000 passed defense)
  const TOTAL_GROUPS = 2000;
  const CHUNK_SIZE = 500;

  console.log(`\n📦 Phase 1: Generating ${TOTAL_GROUPS} Project Groups...`);
  const projectGroupsData: any[] = [];
  const groupIds: string[] = [];

  for (let i = 1; i <= TOTAL_GROUPS; i++) {
    const id = `bulk_prj_${String(i).padStart(5, "0")}`;
    const code = `PRJ-BULK-${String(i).padStart(5, "0")}`;
    const advisor = advisors[i % advisors.length];
    const isLocked = i % 10 !== 0; // 90% locked with advisor

    projectGroupsData.push({
      id,
      projectCode: code,
      titleTh: `โครงงานนวัตกรรมดิจิทัลและการเรียนรู้ของเครื่อง ลำดับที่ ${i}`,
      titleEn: `Digital Innovation and Machine Learning System Vol. ${i}`,
      status: isLocked ? (i % 2 === 0 ? "TOPIC_DEFENSE_PASSED" : "ADVISOR_ACCEPTED") : "FORMING",
      isLocked,
      advisorId: isLocked ? advisor.id : null,
    });
    groupIds.push(id);
  }

  // Insert groups in chunks
  for (let c = 0; c < projectGroupsData.length; c += CHUNK_SIZE) {
    const chunk = projectGroupsData.slice(c, c + CHUNK_SIZE);
    await prisma.projectGroup.createMany({
      data: chunk,
    });
    process.stdout.write(`  Inserted ${Math.min(c + CHUNK_SIZE, TOTAL_GROUPS)}/${TOTAL_GROUPS} groups...\r`);
  }
  console.log(`\n  ✓ Inserted ${TOTAL_GROUPS} Project Groups successfully.`);

  // 3. Phase 2: Generating Submissions (Target: 50,000 rows)
  // Each group has deliverables (Chapters CH1-CH5 and TK2 weeks)
  console.log(`\n📄 Phase 2: Generating Submissions (Target: 50,000+ rows)...`);
  const SUBMISSION_CHUNK = 5000;
  let submissionBuffer: any[] = [];
  let totalSubmissionsCount = 0;

  for (let gIdx = 0; gIdx < groupIds.length; gIdx++) {
    const groupId = groupIds[gIdx];

    // For chapters 1-5 (weekNumber = 0)
    for (const task of tasks) {
      const isApproved = gIdx % 3 === 0;
      const isPending = gIdx % 3 === 1;

      submissionBuffer.push({
        groupId,
        taskId: task.id,
        weekNumber: 0,
        fileName: `${task.code}_Report_Final.pdf`,
        filePath: `/api/files/bulk_${groupId}_${task.code}.pdf`,
        fileSize: 1024 * 1024 * 3, // 3 MB
        fileType: "application/pdf",
        status: isApproved ? "APPROVED" : isPending ? "SUBMITTED_TIER1" : "DRAFT",
        submittedAt: isApproved || isPending ? new Date() : null,
      });

      if (submissionBuffer.length >= SUBMISSION_CHUNK) {
        await prisma.submission.createMany({
          data: submissionBuffer,
        });
        totalSubmissionsCount += submissionBuffer.length;
        process.stdout.write(`  Inserted ${totalSubmissionsCount} submissions...\r`);
        submissionBuffer = [];
      }
    }

    // For TK2 weekly reports (18 weeks per group for every 5th group)
    if (gIdx % 5 === 0) {
      const tk2Task = tasks.find((t) => t.code === "TK2");
      if (tk2Task) {
        for (let w = 1; w <= 18; w++) {
          submissionBuffer.push({
            groupId,
            taskId: tk2Task.id,
            weekNumber: w,
            fileName: `TK2_Week_${w}.pdf`,
            filePath: `/api/files/bulk_${groupId}_tk2_w${w}.pdf`,
            fileSize: 1024 * 512, // 512 KB
            fileType: "application/pdf",
            status: w <= 10 ? "APPROVED" : "SUBMITTED_TIER1",
            submittedAt: new Date(),
          });

          if (submissionBuffer.length >= SUBMISSION_CHUNK) {
            await prisma.submission.createMany({
              data: submissionBuffer,
            });
            totalSubmissionsCount += submissionBuffer.length;
            process.stdout.write(`  Inserted ${totalSubmissionsCount} submissions...\r`);
            submissionBuffer = [];
          }
        }
      }
    }
  }

  if (submissionBuffer.length > 0) {
    await prisma.submission.createMany({
      data: submissionBuffer,
    });
    totalSubmissionsCount += submissionBuffer.length;
  }
  console.log(`\n  ✓ Inserted ${totalSubmissionsCount} Submissions successfully.`);

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log("\n==========================================================");
  console.log(`🎉 Bulk Seeding Completed in ${elapsed}s! Total Rows: ~${TOTAL_GROUPS + totalSubmissionsCount}`);
  console.log("==========================================================");
}

main()
  .catch((e) => {
    console.error("Bulk seeding error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
