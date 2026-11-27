import {
  ACCOUNT_COOLDOWN_MS,
  requireEmailAccounts,
  type EmailAccount,
} from '@/features/email/email-accounts';
import { emailQueueRepository } from '@/features/email/email-queue.repository';
import { sendEmail } from '@/features/email/mailer';
import { applicationRepository } from '@/features/applications/application.repository';
import { resolveResumeForSend } from '@/features/resumes/resume.use-case';

const MAX_RUNTIME_MS = 50_000;
const STUCK_SENDING_MS = 2 * 60_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type ProcessResult = {
  processed: number;
  sent: number;
  failed: number;
  pendingLeft: number;
};

type QueueJob = Awaited<ReturnType<typeof emailQueueRepository.findPending>>[number];

function jobCanUseAccount(job: QueueJob, account: EmailAccount): boolean {
  if (!job.preferredAccountUser) return true;
  return job.preferredAccountUser.toLowerCase() === account.user.toLowerCase();
}

function accountWaitMs(account: EmailAccount, lastSent: Map<string, Date>, now: number): number {
  const previous = lastSent.get(account.user.toLowerCase());
  if (!previous) return 0;
  return Math.max(0, ACCOUNT_COOLDOWN_MS - (now - previous.getTime()));
}

function pickSoonestWait(
  jobs: QueueJob[],
  accounts: EmailAccount[],
  lastSent: Map<string, Date>,
  now: number
): number | null {
  let soonest: number | null = null;

  for (const job of jobs) {
    const pool = accounts.filter((account) => jobCanUseAccount(job, account));
    for (const account of pool) {
      const wait = accountWaitMs(account, lastSent, now);
      if (soonest === null || wait < soonest) soonest = wait;
    }
  }

  return soonest;
}

export async function processEmailQueue(): Promise<ProcessResult> {
  const accounts = requireEmailAccounts();
  const startedAt = Date.now();

  await emailQueueRepository.resetStuckSending(new Date(Date.now() - STUCK_SENDING_MS));

  const accountUsers = accounts.map((a) => a.user);
  const lastSent = await emailQueueRepository.lastSentByAccount(accountUsers);

  let sent = 0;
  let failed = 0;
  let processed = 0;

  const resumeCache = new Map<string, Awaited<ReturnType<typeof resolveResumeForSend>>>();

  while (Date.now() - startedAt < MAX_RUNTIME_MS) {
    const pending = await emailQueueRepository.findPending(Math.max(accounts.length * 3, 10));
    if (pending.length === 0) break;

    const now = Date.now();
    const readyAccounts = accounts.filter(
      (account) => accountWaitMs(account, lastSent, now) === 0
    );

    const assignments: Array<{ job: QueueJob; account: EmailAccount }> = [];
    const usedJobIds = new Set<string>();

    for (const account of readyAccounts) {
      const job = pending.find(
        (item) => !usedJobIds.has(item.id) && jobCanUseAccount(item, account)
      );
      if (!job) continue;
      usedJobIds.add(job.id);
      assignments.push({ job, account });
    }

    if (assignments.length === 0) {
      const waitMs = pickSoonestWait(pending, accounts, lastSent, now);
      if (waitMs === null) break;
      if (waitMs <= 0) break;

      const remaining = MAX_RUNTIME_MS - (Date.now() - startedAt);
      if (waitMs + 50 > remaining) break;
      await sleep(waitMs);
      continue;
    }

    await Promise.all(
      assignments.map(async ({ job, account }) => {
        const claimed = await emailQueueRepository.markSending(job.id);
        if (claimed.count === 0) return;

        processed += 1;

        try {
          let resume = resumeCache.get(job.resumeId || '__default__');
          if (!resume) {
            resume = await resolveResumeForSend(job.resumeId);
            resumeCache.set(job.resumeId || '__default__', resume);
          }

          const result = await sendEmail(
            job.toEmail,
            job.subject,
            job.htmlBody,
            [{ filename: resume.filename, content: resume.content }],
            account
          );

          const sentAt = new Date();
          lastSent.set(account.user.toLowerCase(), sentAt);

          await emailQueueRepository.markSent(job.id, account.user, sentAt);
          await applicationRepository.update(job.applicationId, {
            emailSent: true,
            messageId: result.messageId,
            sentFrom: result.sentFrom,
            sendError: null,
          });

          sent += 1;
        } catch (error: unknown) {
          const errorMessage = error instanceof Error ? error.message : 'Failed to send email';
          await emailQueueRepository.markFailed(job.id, errorMessage);
          await applicationRepository.update(job.applicationId, {
            emailSent: false,
            sendError: errorMessage,
          });
          failed += 1;
        }
      })
    );
  }

  const pendingLeft = await emailQueueRepository.countPending();

  return { processed, sent, failed, pendingLeft };
}
