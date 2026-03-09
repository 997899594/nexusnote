import { describe, expect, test } from "bun:test";
import { buildChapterMarkdown } from "./nodes/generateChapter";
import { shouldRetryChapter } from "./state";

describe("shouldRetryChapter", () => {
  test("retries when failed and attempts < max", () => {
    expect(shouldRetryChapter({ status: "failed", attempts: 1, maxAttempts: 3 })).toBe(true);
  });
});

describe("buildChapterMarkdown", () => {
  test("includes chapter title in markdown", () => {
    const content = buildChapterMarkdown({
      chapterTitle: "Intro to Rust",
      chapterDescription: "Getting started",
      topics: ["Ownership", "Borrowing"],
    });

    expect(content).toContain("# Intro to Rust");
  });
});
