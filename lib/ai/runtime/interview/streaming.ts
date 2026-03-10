import type { InterviewState } from "@/lib/ai/langgraph/interview";
import type { StreamEvent } from "@/lib/ai/runtime/contracts";

export function formatGraphStreamEvent(event: unknown): StreamEvent[] {
  const results: StreamEvent[] = [];

  if (!event || typeof event !== "object") {
    return results;
  }

  const state = event as Partial<InterviewState>;
  const messages = state.messages || [];
  const lastMessage = messages[messages.length - 1];

  if (!lastMessage) {
    return results;
  }

  if (lastMessage._getType() === "ai") {
    const aiMessage = lastMessage as {
      content?: string;
      tool_calls?: Array<{ id: string; name: string; args: unknown }>;
    };

    if (aiMessage.content) {
      results.push({
        type: "message",
        data: {
          role: "assistant",
          content: aiMessage.content,
        },
      });
    }

    if (aiMessage.tool_calls && aiMessage.tool_calls.length > 0) {
      for (const toolCall of aiMessage.tool_calls) {
        results.push({
          type: "tool_call",
          data: {
            id: toolCall.id,
            name: toolCall.name,
            args: toolCall.args,
          },
        });
      }
    }
  }

  if (lastMessage._getType() === "tool") {
    const toolMessage = lastMessage as { content: string; name: string };
    try {
      const result = JSON.parse(toolMessage.content) as {
        success?: boolean;
        profile?: { goal: string | null; background: string | null; outcome: string | null };
        outline?: unknown;
      };

      results.push({
        type: "tool_result",
        data: {
          toolName: toolMessage.name,
          result,
        },
      });

      if (result.success) {
        if (toolMessage.name === "updateProfile" && result.profile) {
          results.push({
            type: "state.patch",
            data: {
              mode: "traditional",
              profile: {
                goal: result.profile.goal,
                background: result.profile.background,
                outcome: result.profile.outcome,
              },
            },
          });
          results.push({
            type: "state_update",
            data: {
              goal: result.profile.goal,
              background: result.profile.background,
              outcome: result.profile.outcome,
            },
          });
        } else if (toolMessage.name === "confirmOutline" && result.outline) {
          results.push({
            type: "state_update",
            data: {
              outline: result.outline,
              interviewStatus: "completed",
            },
          });
          results.push({
            type: "outline.preview",
            data: {
              outline: result.outline,
              version: 1,
            },
          });
        }
      }
    } catch {
      // ignore non-json tool content
    }
  }

  return results;
}
