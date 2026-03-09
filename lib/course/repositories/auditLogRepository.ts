import { db, generationAuditLogs } from "@/db";

export interface AuditLogEntry {
  sessionId: string;
  stage: "intake" | "plan" | "author" | "improve";
  triggerReason: string;
  result: "success" | "fail";
  errorCode?: string;
  errorMessage?: string;
  startedAt?: Date;
  finishedAt?: Date;
}

export async function insertAuditLog(entry: AuditLogEntry): Promise<void> {
  await db.insert(generationAuditLogs).values({
    sessionId: entry.sessionId,
    stage: entry.stage,
    triggerReason: entry.triggerReason,
    result: entry.result,
    errorCode: entry.errorCode ?? null,
    errorMessage: entry.errorMessage ?? null,
    startedAt: entry.startedAt ?? new Date(),
    finishedAt: entry.finishedAt ?? null,
  });
}
