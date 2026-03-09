import { chapterLessonsCurrent, coursePlanChaptersCurrent, coursePlansCurrent, db, eq } from "@/db";
import { normalizeChapterOrders } from "@/db/current-course-repo";

export interface CurrentPlanInput {
  title: string;
  description?: string | null;
  difficulty: string;
  estimatedMinutes: number;
}

export interface CurrentChapterInput {
  chapterOrder: number;
  title: string;
  description?: string | null;
  topics?: string[];
  estimatedMinutes?: number | null;
}

export interface CurrentLessonInput {
  title: string;
  content: string;
  metadata?: unknown;
}

export async function upsertCurrentPlan(sessionId: string, plan: CurrentPlanInput): Promise<void> {
  const now = new Date();

  await db
    .insert(coursePlansCurrent)
    .values({
      sessionId,
      title: plan.title,
      description: plan.description ?? null,
      difficulty: plan.difficulty,
      estimatedMinutes: plan.estimatedMinutes,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: coursePlansCurrent.sessionId,
      set: {
        title: plan.title,
        description: plan.description ?? null,
        difficulty: plan.difficulty,
        estimatedMinutes: plan.estimatedMinutes,
        updatedAt: now,
      },
    });
}

export async function replaceCurrentChapters(
  sessionId: string,
  chapters: CurrentChapterInput[],
): Promise<void> {
  const ordered = normalizeChapterOrders(chapters);
  const now = new Date();

  await db.transaction(async (tx) => {
    await tx
      .delete(coursePlanChaptersCurrent)
      .where(eq(coursePlanChaptersCurrent.sessionId, sessionId));

    if (ordered.length === 0) {
      return;
    }

    await tx.insert(coursePlanChaptersCurrent).values(
      ordered.map((chapter) => ({
        sessionId,
        chapterOrder: chapter.chapterOrder,
        title: chapter.title,
        description: chapter.description ?? null,
        topics: chapter.topics ?? [],
        estimatedMinutes: chapter.estimatedMinutes ?? null,
        updatedAt: now,
      })),
    );
  });
}

export async function upsertCurrentLesson(
  sessionId: string,
  chapterOrder: number,
  lesson: CurrentLessonInput,
): Promise<void> {
  const now = new Date();

  await db
    .insert(chapterLessonsCurrent)
    .values({
      sessionId,
      chapterOrder,
      title: lesson.title,
      content: lesson.content,
      metadata: lesson.metadata,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [chapterLessonsCurrent.sessionId, chapterLessonsCurrent.chapterOrder],
      set: {
        title: lesson.title,
        content: lesson.content,
        metadata: lesson.metadata,
        updatedAt: now,
      },
    });
}

export async function getCurrentPlan(sessionId: string) {
  const [plan] = await db
    .select()
    .from(coursePlansCurrent)
    .where(eq(coursePlansCurrent.sessionId, sessionId))
    .limit(1);

  if (!plan) {
    return null;
  }

  const chapters = await db
    .select()
    .from(coursePlanChaptersCurrent)
    .where(eq(coursePlanChaptersCurrent.sessionId, sessionId))
    .orderBy(coursePlanChaptersCurrent.chapterOrder);

  const lessons = await db
    .select()
    .from(chapterLessonsCurrent)
    .where(eq(chapterLessonsCurrent.sessionId, sessionId))
    .orderBy(chapterLessonsCurrent.chapterOrder);

  return {
    plan,
    chapters,
    lessons,
  };
}
