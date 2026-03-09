import { courseSessions, db } from "@/db";
import type { InterviewProfile } from "@/db/schema";

export async function resolveInterviewState(
  userId: string,
  inputCourseId: string | null,
  message: string,
): Promise<{
  courseId: string;
  profile: InterviewProfile | null;
}> {
  if (inputCourseId) {
    const existing = await db.query.courseSessions.findFirst({
      where: (c, { eq, and }) => and(eq(c.id, inputCourseId), eq(c.userId, userId)),
    });

    if (existing) {
      const dbProfile = existing.interviewProfile as InterviewProfile | null;
      return { courseId: existing.id, profile: dbProfile };
    }
  }

  const initialProfile: InterviewProfile = {
    goal: message.slice(0, 200),
    background: "none",
    outcome: null,
  };

  const [newCourse] = await db
    .insert(courseSessions)
    .values({
      userId,
      title: message.slice(0, 100) || "新课程",
      interviewProfile: initialProfile,
      interviewStatus: "interviewing",
      status: "idle",
    })
    .returning();

  console.log("[Interview] Created course:", newCourse.id);

  return { courseId: newCourse.id, profile: initialProfile };
}
