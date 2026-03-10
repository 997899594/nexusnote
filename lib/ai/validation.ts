/**
 * AI Validation - 2026 Modern Zod Validation
 */

import { z } from "zod";

export const ChatRequestSchema = z.object({
  messages: z.array(z.unknown()).min(1),
  intent: z.enum(["CHAT", "INTERVIEW", "COURSE", "EDITOR", "SEARCH", "SKILLS"]).optional(),
  sessionId: z.string().optional(),
  personaSlug: z
    .string()
    .regex(/^[a-z0-9_-]+$/)
    .min(1)
    .optional(),
  courseId: z.string().uuid().nullish(), // 允许 null 或 undefined
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const InterviewModeSchema = z.enum(["traditional", "intelligent"]);

export const InterviewRequestSchema = z.object({
  message: z.string().trim().min(1),
  threadId: z.string().trim().min(1).optional(),
  courseId: z.string().uuid().nullable().optional(),
  idempotencyKey: z.string().trim().min(1).optional(),
  mode: InterviewModeSchema.optional(),
  modeSwitchRequested: InterviewModeSchema.optional(),
});

export type InterviewRequest = z.infer<typeof InterviewRequestSchema>;
export type ChatRequest = z.infer<typeof ChatRequestSchema>;
export type Intent = ChatRequest["intent"];

export function validateRequest(data: unknown) {
  return ChatRequestSchema.safeParse(data);
}
