import { getFollowUpCutoff } from '@/lib/follow-up';
import { prisma } from '@/lib/prisma';

export type SenderStat = {
  sentFrom: string;
  sent: number;
  opened: number;
  replied: number;
};

export type ApplicationStats = {
  total: number;
  sent: number;
  opened: number;
  replied: number;
  interview: number;
  followUpDue: number;
  openRate: number;
  replyRate: number;
  bySender: SenderStat[];
};

function rate(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 1000) / 10;
}

export async function getApplicationStats(): Promise<ApplicationStats> {
  const followUpCutoff = getFollowUpCutoff();

  const [total, sent, opened, replied, interview, followUpDue, sentRows] = await Promise.all([
    prisma.application.count(),
    prisma.application.count({ where: { emailSent: true } }),
    prisma.application.count({ where: { openedAt: { not: null } } }),
    prisma.application.count({ where: { status: 'replied' } }),
    prisma.application.count({ where: { status: 'interview' } }),
    prisma.application.count({
      where: {
        emailSent: true,
        status: 'applied',
        appliedAt: { lte: followUpCutoff },
        replyAt: null,
      },
    }),
    prisma.application.findMany({
      where: { emailSent: true, sentFrom: { not: null } },
      select: { sentFrom: true, openedAt: true, status: true },
    }),
  ]);

  const senderMap = new Map<string, SenderStat>();
  for (const row of sentRows) {
    const key = row.sentFrom || 'unknown';
    const current = senderMap.get(key) || { sentFrom: key, sent: 0, opened: 0, replied: 0 };
    current.sent += 1;
    if (row.openedAt) current.opened += 1;
    if (row.status === 'replied') current.replied += 1;
    senderMap.set(key, current);
  }

  const bySender = [...senderMap.values()].sort((a, b) => b.sent - a.sent);

  return {
    total,
    sent,
    opened,
    replied,
    interview,
    followUpDue,
    openRate: rate(opened, sent),
    replyRate: rate(replied, sent),
    bySender,
  };
}
