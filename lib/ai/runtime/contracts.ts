import { z } from "zod";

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
