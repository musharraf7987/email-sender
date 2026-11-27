import { waitUntil } from '@vercel/functions';

/**
 * Fire-and-forget work that continues after the HTTP response when possible.
 * Uses Vercel waitUntil; locally the promise still runs until the process ends.
 */
export function runInBackground(task: () => Promise<void>): void {
  const promise = task().catch((error) => {
    console.error('Background task failed:', error);
  });

  try {
    waitUntil(promise);
  } catch {
    void promise;
  }
}
