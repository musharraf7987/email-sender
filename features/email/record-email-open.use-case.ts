import { sendTelegramMessage } from '@/features/notifications/telegram';
import { prisma } from '@/lib/prisma';

export type RecordEmailOpenResult = {
  recorded: boolean;
  firstOpen: boolean;
  applicationId?: string;
};

export async function recordEmailOpen(token: string): Promise<RecordEmailOpenResult> {
  const cleaned = token.trim();
  if (!cleaned) return { recorded: false, firstOpen: false };

  const app = await prisma.application.findUnique({
    where: { openTrackToken: cleaned },
    select: {
      id: true,
      email: true,
      companyName: true,
      jobType: true,
      subject: true,
      sentFrom: true,
      openedAt: true,
    },
  });

  if (!app) return { recorded: false, firstOpen: false };

  const now = new Date();
  const firstOpen = !app.openedAt;

  if (firstOpen) {
    // Claim first-open atomically to avoid duplicate Telegram alerts
    const claimed = await prisma.application.updateMany({
      where: { id: app.id, openedAt: null },
      data: {
        openedAt: now,
        lastOpenedAt: now,
        openCount: 1,
      },
    });

    if (claimed.count === 0) {
      await prisma.application.update({
        where: { id: app.id },
        data: {
          openCount: { increment: 1 },
          lastOpenedAt: now,
        },
      });
      return { recorded: true, firstOpen: false, applicationId: app.id };
    }

    const lines = [
      'Email opened!',
      '',
      `To: ${app.email}`,
      `Company: ${app.companyName || '—'}`,
      `Role: ${app.jobType}`,
      `Subject: ${app.subject}`,
      `Sent from: ${app.sentFrom || '—'}`,
      '',
      'Recruiter likely viewed your application (approximate — images must load).',
    ];

    void sendTelegramMessage(lines.join('\n')).catch((error) => {
      console.error('Open Telegram alert failed:', error);
    });

    return { recorded: true, firstOpen: true, applicationId: app.id };
  }

  await prisma.application.update({
    where: { id: app.id },
    data: {
      openCount: { increment: 1 },
      lastOpenedAt: now,
    },
  });

  return { recorded: true, firstOpen: false, applicationId: app.id };
}
