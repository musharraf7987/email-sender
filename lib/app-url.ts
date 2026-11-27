/** Public base URL for tracking pixels and absolute links */
export function getAppBaseUrl(): string {
  const configured = process.env.APP_URL?.trim().replace(/\/$/, '');
  const vercel = process.env.VERCEL_URL?.trim().replace(/\/$/, '');
  const vercelUrl = vercel
    ? vercel.startsWith('http')
      ? vercel
      : `https://${vercel}`
    : '';

  // Prefer a public URL — localhost pixels cannot be loaded by Gmail
  if (configured && !/localhost|127\.0\.0\.1/i.test(configured)) {
    return configured;
  }
  if (vercelUrl) return vercelUrl;
  if (configured) return configured;
  return 'http://localhost:3000';
}
