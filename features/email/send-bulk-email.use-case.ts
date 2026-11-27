import { applicationRepository } from '@/features/applications/application.repository';
import { getExpiryDate } from '@/features/applications/application.service';
import {
  findEmailAccount,
  requireEmailAccounts,
} from '@/features/email/email-accounts';
import { emailQueueRepository } from '@/features/email/email-queue.repository';
import { processEmailQueue } from '@/features/email/process-email-queue.use-case';
import { runInBackground } from '@/features/email/run-in-background';
import { sendEmailSchema, type SendEmailInput } from '@/features/email/send-email.schema';
import { resolveResumeForSend } from '@/features/resumes/resume.use-case';
import { templateRepository } from '@/features/templates/template.repository';
import { NotFoundError, ValidationError } from '@/lib/api/errors';
import { companyNameFromEmail, extractDomain } from '@/lib/company';
import { applyTemplate, textToHtml } from '@/lib/template-utils';
import {
  appendOpenTrackingPixel,
  createOpenTrackToken,
} from '@/lib/tracking-pixel';
import { normalizeEmail } from '@/lib/validators/email';
import type { SendEmailResult } from '@/types';

export async function sendBulkEmail(input: unknown): Promise<{
  allSuccess: boolean;
  message: string;
  results: SendEmailResult[];
  queued: boolean;
}> {
  const accounts = requireEmailAccounts();

  const { emails, templateId, jobTitle, recruiterPhone, fromAccount } =
    sendEmailSchema.parse(input);

  const preferredRaw = fromAccount?.trim() || 'all';
  const preferredAccountUser =
    preferredRaw === 'all' || preferredRaw === '' ? null : preferredRaw;

  if (preferredAccountUser && !findEmailAccount(preferredAccountUser)) {
    throw new ValidationError(
      `Sender account "${preferredAccountUser}" is not configured in EMAIL_ACCOUNTS`
    );
  }

  const template = await templateRepository.findUnique(templateId);
  if (!template) {
    throw new NotFoundError('Template not found');
  }

  const subject = applyTemplate(template.subject, { jobTitle });
  const plainBody = applyTemplate(template.body, { jobTitle });
  const baseHtmlBody = textToHtml(plainBody);

  await resolveResumeForSend(template.resumeId);

  const appliedAt = new Date();
  const expiresAt = getExpiryDate(appliedAt);
  const phone = recruiterPhone?.trim() || null;

  const results: SendEmailResult[] = [];
  const queueJobs: Array<{
    applicationId: string;
    toEmail: string;
    subject: string;
    htmlBody: string;
    resumeId: string | null;
    preferredAccountUser: string | null;
  }> = [];

  for (const rawEmail of emails) {
    const normalizedEmail = normalizeEmail(rawEmail);
    const domain = extractDomain(normalizedEmail);
    const companyName = companyNameFromEmail(normalizedEmail);
    const openTrackToken = createOpenTrackToken();
    const htmlBody = appendOpenTrackingPixel(baseHtmlBody, openTrackToken);

    const application = await applicationRepository.create({
      email: normalizedEmail,
      domain,
      companyName,
      jobType: template.name,
      subject,
      status: 'applied',
      appliedAt,
      expiresAt,
      jobTitle,
      source: 'email-sender',
      recruiterPhone: phone,
      emailSent: false,
      openTrackToken,
    });

    queueJobs.push({
      applicationId: application.id,
      toEmail: normalizedEmail,
      subject,
      htmlBody,
      resumeId: template.resumeId,
      preferredAccountUser,
    });

    results.push({
      email: normalizedEmail,
      success: true,
      queued: true,
      message: preferredAccountUser
        ? `Queued from ${preferredAccountUser}`
        : 'Queued — rotating sender accounts',
      applicationId: application.id,
    });
  }

  if (queueJobs.length > 0) {
    await emailQueueRepository.createMany(queueJobs);
    runInBackground(async () => {
      await processEmailQueue();
    });
  }

  const senderLabel = preferredAccountUser
    ? preferredAccountUser
    : `${accounts.length} account(s) (rotate)`;

  return {
    allSuccess: true,
    queued: true,
    message: `${results.length} email(s) queued via ${senderLabel}. Sending starts immediately.`,
    results,
  };
}

export type { SendEmailInput };
