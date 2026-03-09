/**
 * Interview Tools - LangGraph Version
 *
 * 两个工具：
 * - updateProfile: 更新访谈画像
 * - confirmOutline: 生成/更新课程大纲
 */

import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { courseSessions, db, eq } from "@/db";
import type { InterviewProfile } from "@/db/schema";

// ============================================
// Schemas
// ============================================

const LearningLevelSchema = z.enum(["none", "beginner", "intermediate", "advanced"]);

export const UpdateProfileSchema = z.object({
  goal: z.string().optional().describe("学习目标"),
  background: LearningLevelSchema.optional().describe("基础水平"),
  outcome: z.string().optional().describe("期望成果"),
});

export const ConfirmOutlineSchema = z.object({
  title: z.string().describe("课程标题"),
  description: z.string().optional().describe("课程描述"),
  difficulty: z.enum(["beginner", "intermediate", "advanced"]).describe("难度级别"),
  estimatedMinutes: z.number().describe("预计学习时长(分钟)"),
  chapters: z
    .array(
      z.object({
        title: z.string().describe("章节标题"),
        description: z.string().optional().describe("章节描述"),
        topics: z.array(z.string()).optional().describe("章节主题列表"),
      }),
    )
    .min(1)
    .describe("课程章节列表"),
});

// ============================================
// Types
// ============================================

export interface UpdateProfileOutput {
  success: boolean;
  profile?: InterviewProfile;
  error?: string;
}

export interface ConfirmOutlineOutput {
  success: boolean;
  outline?: z.infer<typeof ConfirmOutlineSchema>;
  error?: string;
}

// ============================================
// Tool Factory
// ============================================

export interface InterviewToolContext {
  userId: string;
  courseId: string;
}

export function createInterviewTools(ctx: InterviewToolContext) {
  const { userId, courseId } = ctx;

  if (!courseId) {
    throw new Error("Interview tools require courseId");
  }

  /**
   * updateProfile: 更新访谈画像
   */
  const updateProfileTool = tool(
    async (input): Promise<UpdateProfileOutput> => {
      // 权限验证
      const course = await db.query.courseSessions.findFirst({
        where: eq(courseSessions.id, courseId),
      });

      if (!course) {
        return { success: false, error: "课程不存在" };
      }

      if (course.userId !== userId) {
        return { success: false, error: "无权修改此课程" };
      }

      // 合并现有 profile 和新输入
      const currentProfile = (course.interviewProfile as InterviewProfile) ?? {
        goal: null,
        background: "none",
        outcome: null,
      };

      const updatedProfile: InterviewProfile = {
        goal: input.goal ?? currentProfile.goal,
        background: input.background ?? currentProfile.background,
        outcome: input.outcome ?? currentProfile.outcome,
      };

      // 更新数据库
      await db
        .update(courseSessions)
        .set({
          interviewProfile: updatedProfile,
          updatedAt: new Date(),
        })
        .where(eq(courseSessions.id, courseId));

      return { success: true, profile: updatedProfile };
    },
    {
      name: "updateProfile",
      description:
        "更新用户访谈画像。收集到 goal、background 或 outcome 时调用。返回更新后的完整 profile。",
      schema: UpdateProfileSchema,
    },
  );

  /**
   * confirmOutline: 生成/更新课程大纲
   */
  const confirmOutlineTool = tool(
    async (outline): Promise<ConfirmOutlineOutput> => {
      // 权限验证
      const course = await db.query.courseSessions.findFirst({
        where: eq(courseSessions.id, courseId),
      });

      if (!course) {
        return { success: false, error: "课程不存在" };
      }

      if (course.userId !== userId) {
        return { success: false, error: "无权修改此课程" };
      }

      // 保存 outline 到数据库
      await db
        .update(courseSessions)
        .set({
          title: outline.title,
          description: outline.description,
          difficulty: outline.difficulty,
          estimatedMinutes: outline.estimatedMinutes,
          outlineData: outline,
          interviewStatus: "completed",
          status: "outline_confirmed",
          updatedAt: new Date(),
        })
        .where(eq(courseSessions.id, courseId));

      return { success: true, outline };
    },
    {
      name: "confirmOutline",
      description:
        "生成或更新课程大纲。三个指标收集完成后首次调用，用户提出修改建议时再次调用更新。返回完整 outline。",
      schema: ConfirmOutlineSchema,
    },
  );

  return {
    updateProfile: updateProfileTool,
    confirmOutline: confirmOutlineTool,
  };
}

export type InterviewTools = ReturnType<typeof createInterviewTools>;
