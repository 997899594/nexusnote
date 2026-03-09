import { END, MemorySaver, StateGraph, StateSchema } from "@langchain/langgraph";
import { z } from "zod";
import { generateChapter } from "./nodes/generateChapter";
import { shouldRetryChapter } from "./state";

const AuthorStateSchema = new StateSchema({
  sessionId: z.string(),
  chapterOrder: z.number(),
  status: z.enum(["queued", "running", "succeeded", "failed"]).default("queued"),
  attempts: z.number().default(0),
  maxAttempts: z.number().default(3),
  errorCode: z.string().nullable().default(null),
  errorMessage: z.string().nullable().default(null),
});

export type AuthorState = typeof AuthorStateSchema.State;

function routeAfterGenerate(state: AuthorState): "generate" | "end" {
  if (
    shouldRetryChapter({
      status: state.status,
      attempts: state.attempts,
      maxAttempts: state.maxAttempts,
    })
  ) {
    return "generate";
  }

  return "end";
}

async function generateNode(state: AuthorState): Promise<Partial<AuthorState>> {
  const result = await generateChapter({
    sessionId: state.sessionId,
    chapterOrder: state.chapterOrder,
  });

  return {
    status: result.status,
    attempts: result.attempts,
    maxAttempts: result.maxAttempts,
    errorCode: result.errorCode ?? null,
    errorMessage: result.errorMessage ?? null,
  };
}

export function createAuthorGraph() {
  const workflow = new StateGraph(AuthorStateSchema)
    .addNode("generate", generateNode)
    .addEdge("__start__", "generate")
    .addConditionalEdges("generate", routeAfterGenerate, {
      generate: "generate",
      end: END,
    });

  return workflow.compile({
    checkpointer: new MemorySaver(),
  });
}

export async function runAuthorGraph(input: {
  sessionId: string;
  chapterOrder: number;
  maxAttempts?: number;
}) {
  const graph = createAuthorGraph();

  const state = (await graph.invoke({
    sessionId: input.sessionId,
    chapterOrder: input.chapterOrder,
    status: "queued",
    attempts: 0,
    maxAttempts: input.maxAttempts ?? 3,
    errorCode: null,
    errorMessage: null,
  })) as AuthorState;

  return state;
}
