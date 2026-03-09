import { describe, expect, test } from "bun:test";
import { buildChapterKey, normalizeChapterOrders } from "./current-course-repo";

describe("buildChapterKey", () => {
  test("builds stable key", () => {
    expect(buildChapterKey("session-1", 3)).toBe("session-1#3");
  });
});

describe("normalizeChapterOrders", () => {
  test("sorts chapters by chapterOrder ascending", () => {
    const normalized = normalizeChapterOrders([
      { chapterOrder: 3, title: "C" },
      { chapterOrder: 1, title: "A" },
      { chapterOrder: 2, title: "B" },
    ]);

    expect(normalized.map((item) => item.chapterOrder)).toEqual([1, 2, 3]);
  });
});
