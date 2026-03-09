export function shouldRetryChapter(input: {
  status: string;
  attempts: number;
  maxAttempts: number;
}) {
  return input.status === "failed" && input.attempts < input.maxAttempts;
}
