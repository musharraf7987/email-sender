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
    select: { id: true, openedAt: true, openCount: true },
  });

  if (!app) return { recorded: false, firstOpen: false };

  const now = new Date();
  const firstOpen = !app.openedAt;

  await prisma.application.update({
    where: { id: app.id },
    data: {
      openCount: { increment: 1 },
      lastOpenedAt: now,
      ...(firstOpen ? { openedAt: now } : {}),
    },
  });

  return { recorded: true, firstOpen, applicationId: app.id };
}
