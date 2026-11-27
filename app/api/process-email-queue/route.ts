import { NextRequest } from 'next/server';
import { processEmailQueue } from '@/features/email/process-email-queue.use-case';
import { withApiHandler } from '@/lib/api/handler';
import { ok } from '@/lib/api/response';

export const maxDuration = 60;

export const GET = withApiHandler(async (_request: NextRequest) => {
  const result = await processEmailQueue();
  return ok({
    message: `Processed ${result.processed} job(s): ${result.sent} sent, ${result.failed} failed, ${result.pendingLeft} pending`,
    ...result,
  });
});

export const POST = GET;
