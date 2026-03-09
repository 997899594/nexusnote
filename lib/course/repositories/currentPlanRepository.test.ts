import { describe, expect, test } from "bun:test";
import { normalizeChapterOrders } from "@/db/current-course-repo";

describe("normalizeChapterOrders", () => {
  test("sorts by chapterOrder ascending", () => {
    const result = normalizeChapterOrders([
      { chapterOrder: 2, title: "B" },
      { chapterOrder: 1, title: "A" },
    ]);

    expect(result.map((x: { chapterOrder: number }) => x.chapterOrder)).toEqual([1, 2]);
  });
});
