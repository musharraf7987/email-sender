require('dotenv').config({ path: '.env' });
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

async function main() {
  const apps = await p.application.findMany({
    orderBy: { createdAt: 'desc' },
    take: 5,
    select: {
      email: true,
      emailSent: true,
      openTrackToken: true,
      openedAt: true,
      openCount: true,
      createdAt: true,
    },
  });
  console.log(JSON.stringify(apps, null, 2));

  const jobs = await p.emailQueueJob.findMany({
    orderBy: { createdAt: 'desc' },
    take: 2,
    select: { htmlBody: true, status: true, toEmail: true },
  });
  for (const job of jobs) {
    const match = job.htmlBody.match(/src="([^"]*track\/open[^"]*)"/);
    console.log({
      toEmail: job.toEmail,
      status: job.status,
      pixelUrl: match?.[1] || 'NO_PIXEL',
    });
  }
}

main()
  .catch(console.error)
  .finally(() => p.$disconnect());
