import { getApplicationStats } from '@/features/applications/get-application-stats.use-case';
import { withApiHandler } from '@/lib/api/handler';
import { ok } from '@/lib/api/response';

export const dynamic = 'force-dynamic';

export const GET = withApiHandler(async () => {
  const stats = await getApplicationStats();
  return ok({ stats });
});
