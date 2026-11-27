import { prisma } from '@/lib/prisma';

export const emailQueueRepository = {
  createMany: (
    jobs: Array<{
      applicationId: string;
      toEmail: string;
      subject: string;
      htmlBody: string;
      resumeId: string | null;
      preferredAccountUser?: string | null;
    }>
  ) =>
    prisma.emailQueueJob.createMany({
      data: jobs.map((job) => ({
        applicationId: job.applicationId,
        toEmail: job.toEmail,
        subject: job.subject,
        htmlBody: job.htmlBody,
        resumeId: job.resumeId,
        preferredAccountUser: job.preferredAccountUser ?? null,
        status: 'pending',
      })),
    }),

  findPending: (limit = 50) =>
    prisma.emailQueueJob.findMany({
      where: { status: 'pending' },
      orderBy: { createdAt: 'asc' },
      take: limit,
    }),

  markSending: (id: string) =>
    prisma.emailQueueJob.updateMany({
      where: { id, status: 'pending' },
      data: { status: 'sending', attempts: { increment: 1 } },
    }),

  markSent: (id: string, accountUser: string, sentAt: Date) =>
    prisma.emailQueueJob.update({
      where: { id },
      data: {
        status: 'sent',
        accountUser,
        sentAt,
        lastError: null,
      },
    }),

  markFailed: (id: string, error: string) =>
    prisma.emailQueueJob.update({
      where: { id },
      data: {
        status: 'failed',
        lastError: error,
      },
    }),

  resetStuckSending: (olderThan: Date) =>
    prisma.emailQueueJob.updateMany({
      where: {
        status: 'sending',
        updatedAt: { lt: olderThan },
      },
      data: { status: 'pending' },
    }),

  lastSentByAccount: async (accountUsers: string[]) => {
    const rows = await prisma.emailQueueJob.findMany({
      where: {
        status: 'sent',
        accountUser: { in: accountUsers },
        sentAt: { not: null },
      },
      orderBy: { sentAt: 'desc' },
      distinct: ['accountUser'],
      select: { accountUser: true, sentAt: true },
    });

    const map = new Map<string, Date>();
    for (const row of rows) {
      if (row.accountUser && row.sentAt) {
        map.set(row.accountUser.toLowerCase(), row.sentAt);
      }
    }
    return map;
  },

  countPending: () => prisma.emailQueueJob.count({ where: { status: 'pending' } }),
};
