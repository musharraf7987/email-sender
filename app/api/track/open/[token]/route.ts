import { NextRequest, NextResponse } from 'next/server';
import { recordEmailOpen } from '@/features/email/record-email-open.use-case';
import { TRANSPARENT_GIF } from '@/lib/tracking-pixel';

export const dynamic = 'force-dynamic';

type RouteContext = { params: { token: string } };

export async function GET(_request: NextRequest, context: RouteContext) {
  const token = context.params.token;

  try {
    await recordEmailOpen(token);
  } catch (error) {
    console.error('Open tracking failed:', error);
  }

  return new NextResponse(TRANSPARENT_GIF, {
    status: 200,
    headers: {
      'Content-Type': 'image/gif',
      'Content-Length': String(TRANSPARENT_GIF.length),
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      Pragma: 'no-cache',
      Expires: '0',
    },
  });
}
