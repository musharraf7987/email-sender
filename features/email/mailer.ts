import nodemailer, { type Transporter } from 'nodemailer';
import { getEmailAccounts, type EmailAccount } from '@/features/email/email-accounts';

type Attachment = {
  filename?: string;
  content?: string | Buffer;
  path?: string;
  contentType?: string;
  cid?: string;
};

const transporters = new Map<string, Transporter>();

function getTransporter(account: EmailAccount): Transporter {
  const key = account.user.toLowerCase();
  const existing = transporters.get(key);
  if (existing) return existing;

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: account.user,
      pass: account.pass,
    },
  });
  transporters.set(key, transporter);
  return transporter;
}

export const verifyConnection = async () => {
  try {
    const accounts = getEmailAccounts();
    if (accounts.length === 0) return false;
    await Promise.all(accounts.map((account) => getTransporter(account).verify()));
    return true;
  } catch (error) {
    console.error('Email connection error:', error);
    return false;
  }
};

export const sendEmail = async (
  to: string,
  subject: string,
  html: string,
  attachments?: Attachment[],
  account?: EmailAccount
) => {
  const accounts = getEmailAccounts();
  const sender = account ?? accounts[0];
  if (!sender) {
    throw new Error('No email account configured');
  }

  const info = await getTransporter(sender).sendMail({
    from: `"${sender.fromName}" <${sender.user}>`,
    to,
    subject,
    html,
    attachments,
  });

  return {
    success: true as const,
    messageId: info.messageId,
    sentFrom: sender.user,
  };
};
