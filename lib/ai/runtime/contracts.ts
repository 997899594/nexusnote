import { z } from "zod";

const InterviewModeSchema = z.enum(["traditional", "intelligent"]);

export const StreamEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("message"),
    data: z.object({ role: z.literal("assistant"), content: z.string() }),
  }),
  z.object({
    type: z.literal("tool_call"),
    data: z.object({ id: z.string(), name: z.string(), args: z.unknown() }),
  }),
  z.object({
    type: z.literal("tool_result"),
    data: z.object({ toolName: z.string(), result: z.unknown() }),
  }),
  z.object({
    type: z.literal("state_update"),
    data: z.record(z.string(), z.unknown()),
  }),
  z.object({
    type: z.literal("session.meta"),
    data: z.object({
      mode: InterviewModeSchema,
      turnIndex: z.number().int().nonnegative(),
    }),
  }),
  z.object({
    type: z.literal("state.patch"),
    data: z.union([
      z.object({
        mode: z.literal("traditional"),
        profile: z.object({
          goal: z.string().nullable().optional(),
          background: z.string().nullable().optional(),
          outcome: z.string().nullable().optional(),
        }),
      }),
      z.object({
        mode: z.literal("intelligent"),
        signalsPatch: z.record(z.string(), z.unknown()),
        stopScore: z.number().optional(),
      }),
    ]),
  }),
  z.object({
    type: z.literal("decision.log"),
    data: z.object({
      decisionAtStake: z.string(),
      qvs: z.number(),
      asked: z.boolean(),
      reason: z.string(),
    }),
  }),
  z.object({
    type: z.literal("question.selected"),
    data: z.object({
      question: z.string(),
      unknownKey: z.string(),
      expectedImpact: z.string(),
    }),
  }),
  z.object({
    type: z.literal("outline.preview"),
    data: z.object({ outline: z.unknown(), version: z.number().int().nonnegative() }),
  }),
  z.object({
    type: z.literal("mode.switch"),
    data: z.object({
      requested: InterviewModeSchema,
      effectiveFromTurn: z.number().int().positive(),
    }),
  }),
  z.object({
    type: z.literal("warning"),
    data: z.object({ code: z.string(), message: z.string() }),
  }),
  z.object({
    type: z.literal("error"),
    data: z.object({ message: z.string(), code: z.string().optional() }),
  }),
  z.object({
    type: z.literal("interrupt"),
    data: z.unknown().optional(),
  }),
  z.object({ type: z.literal("done"), data: z.object({}).optional() }),
]);

export type StreamEvent = z.infer<typeof StreamEventSchema>;
