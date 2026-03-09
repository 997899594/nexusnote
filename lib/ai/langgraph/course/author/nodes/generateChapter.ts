import { and, chapterGenerationJobs, coursePlanChaptersCurrent, db, eq } from "@/db";
import { insertAuditLog } from "@/lib/course/repositories/auditLogRepository";
import { upsertCurrentLesson } from "@/lib/course/repositories/currentPlanRepository";

export interface ChapterSource {
  chapterTitle: string;
  chapterDescription?: string | null;
  topics: string[];
}

export function buildChapterMarkdown(source: ChapterSource): string {
  const topicLines =
    source.topics.length > 0 ? source.topics.map((t) => `- ${t}`).join("\n") : "- 核心概念";

  return [
    `# ${source.chapterTitle}`,
    "",
    source.chapterDescription ?? "",
    "",
    "## 学习目标",
    topicLines,
    "",
    "## 章节内容",
    "本章内容已根据当前学习目标自动生成。",
  ]
    .filter((line, index, arr) => !(line === "" && arr[index - 1] === ""))
    .join("\n");
}

export interface GenerateChapterInput {
  sessionId: string;
  chapterOrder: number;
}

export interface GenerateChapterResult {
  status: "succeeded" | "failed";
  attempts: number;
  maxAttempts: number;
  errorCode?: string;
  errorMessage?: string;
}

export async function generateChapter(input: GenerateChapterInput): Promise<GenerateChapterResult> {
  const [job] = await db
    .select()
    .from(chapterGenerationJobs)
    .where(
      and(
        eq(chapterGenerationJobs.sessionId, input.sessionId),
        eq(chapterGenerationJobs.chapterOrder, input.chapterOrder),
      ),
    )
    .limit(1);

  if (!job) {
    throw new Error("Chapter generation job not found");
  }

  const now = new Date();

  try {
    await db
      .update(chapterGenerationJobs)
      .set({
        status: "running",
        startedAt: now,
        updatedAt: now,
      })
      .where(eq(chapterGenerationJobs.id, job.id));

    const [chapter] = await db
      .select()
      .from(coursePlanChaptersCurrent)
      .where(
        and(
          eq(coursePlanChaptersCurrent.sessionId, input.sessionId),
          eq(coursePlanChaptersCurrent.chapterOrder, input.chapterOrder),
        ),
      )
      .limit(1);

    if (!chapter) {
      throw new Error("Chapter source not found");
    }

    const content = buildChapterMarkdown({
      chapterTitle: chapter.title,
      chapterDescription: chapter.description,
      topics: chapter.topics ?? [],
    });

    await upsertCurrentLesson(input.sessionId, input.chapterOrder, {
      title: chapter.title,
      content,
      metadata: {
        chapterOrder: input.chapterOrder,
      },
    });

    await db
      .update(chapterGenerationJobs)
      .set({
        status: "succeeded",
        attempts: job.attempts + 1,
        errorCode: null,
        errorMessage: null,
        finishedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(chapterGenerationJobs.id, job.id));

    await insertAuditLog({
      sessionId: input.sessionId,
      stage: "author",
      triggerReason: `chapter_${input.chapterOrder}`,
      result: "success",
      startedAt: now,
      finishedAt: new Date(),
    });

    return {
      status: "succeeded",
      attempts: job.attempts + 1,
      maxAttempts: job.maxAttempts,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const nextAttempts = job.attempts + 1;

    await db
      .update(chapterGenerationJobs)
      .set({
        status: "failed",
        attempts: nextAttempts,
        errorCode: "AUTHOR_GENERATION_FAILED",
        errorMessage: message,
        finishedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(chapterGenerationJobs.id, job.id));

    await insertAuditLog({
      sessionId: input.sessionId,
      stage: "author",
      triggerReason: `chapter_${input.chapterOrder}`,
      result: "fail",
      errorCode: "AUTHOR_GENERATION_FAILED",
      errorMessage: message,
      startedAt: now,
      finishedAt: new Date(),
    });

    return {
      status: "failed",
      attempts: nextAttempts,
      maxAttempts: job.maxAttempts,
      errorCode: "AUTHOR_GENERATION_FAILED",
      errorMessage: message,
    };
  }
}
