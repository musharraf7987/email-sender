import { getPublicSenderAccounts } from '@/features/email/email-accounts';
import { withApiHandler } from '@/lib/api/handler';
import { ok } from '@/lib/api/response';

export const GET = withApiHandler(async () => {
  const accounts = getPublicSenderAccounts();
  return ok({ accounts });
});
