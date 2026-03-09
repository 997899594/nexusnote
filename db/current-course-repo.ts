export function buildChapterKey(sessionId: string, chapterOrder: number) {
  return `${sessionId}#${chapterOrder}`;
}

export function normalizeChapterOrders<T extends { chapterOrder: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.chapterOrder - b.chapterOrder);
}
