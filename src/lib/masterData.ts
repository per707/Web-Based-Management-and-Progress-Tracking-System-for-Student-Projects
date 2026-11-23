import { prisma } from "@/lib/prisma";
import { unstable_cache } from "next/cache";

/**
 * Cached Task Categories query
 * Eliminates redundant database roundtrips to Singapore for static master curriculum data.
 * Revalidates every 1 hour or when 'master-tasks' cache tag is invalidated.
 * Gracefully falls back to direct database query if called outside Next.js incremental cache context.
 */
async function queryTaskCategories() {
  return prisma.taskCategory.findMany({
    orderBy: { sequence: "asc" },
    include: {
      tasks: {
        orderBy: { sequence: "asc" },
        include: { prerequisiteTask: true },
      },
    },
  });
}

const _cachedTaskCategories = unstable_cache(
  queryTaskCategories,
  ["task-categories-master-v2"],
  {
    revalidate: 3600, // 1 hour in production
    tags: ["master-tasks"],
  }
);

export async function getCachedTaskCategories() {
  if (process.env.NODE_ENV !== "production") {
    return queryTaskCategories();
  }
  try {
    return await _cachedTaskCategories();
  } catch {
    return queryTaskCategories();
  }
}

