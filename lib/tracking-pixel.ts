import { randomBytes } from 'crypto';
import { getAppBaseUrl } from '@/lib/app-url';

export function createOpenTrackToken(): string {
  return randomBytes(24).toString('hex');
}

export function appendOpenTrackingPixel(htmlBody: string, token: string): string {
  const src = `${getAppBaseUrl()}/api/track/open/${encodeURIComponent(token)}`;
  const pixel = `<img src="${src}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;opacity:0" />`;
  return `${htmlBody}${pixel}`;
}

/** 1x1 transparent GIF */
export const TRANSPARENT_GIF = Buffer.from(
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
  'base64'
);
