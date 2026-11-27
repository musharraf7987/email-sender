/**
 * Fire-and-forget work that continues after the HTTP response when possible.
 * Uses Vercel waitUntil when available; otherwise starts the promise locally.
 */
export function runInBackground(task: () => Promise<void>): void {
  const promise = task().catch((error) => {
    console.error('Background task failed:', error);
  });

  try {
    // Optional dependency — present on Vercel runtime
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const vercel = require('@vercel/functions') as {
      waitUntil?: (p: Promise<unknown>) => void;
    };
    if (typeof vercel.waitUntil === 'function') {
      vercel.waitUntil(promise);
      return;
    }
  } catch {
    // not on Vercel / package not installed
  }

  void promise;
}
