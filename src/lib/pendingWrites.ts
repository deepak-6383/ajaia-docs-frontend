/**
 * Leaving the editor starts a final save. The next page waits for it before
 * loading, so it never shows, or starts editing from, the text before that save.
 */
const pending = new Set<Promise<unknown>>();

export function trackWrite(write: Promise<unknown>): void {
  const settled = write.catch(() => {}).finally(() => pending.delete(settled));
  pending.add(settled);
}

export async function pendingWrites(): Promise<void> {
  await Promise.all(pending);
}
