export type EmailAccount = {
  user: string;
  pass: string;
  fromName: string;
};

const DEFAULT_FROM_NAME = 'Musharraf';
export const ACCOUNT_COOLDOWN_MS = 15_000;

function parseAccountsJson(raw: string): EmailAccount[] {
  const parsed = JSON.parse(raw) as unknown;
  if (!Array.isArray(parsed)) {
    throw new Error('EMAIL_ACCOUNTS must be a JSON array');
  }

  return parsed
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const row = item as Record<string, unknown>;
      const user = typeof row.user === 'string' ? row.user.trim() : '';
      const pass = typeof row.pass === 'string' ? row.pass.trim() : '';
      const fromName =
        typeof row.fromName === 'string' && row.fromName.trim()
          ? row.fromName.trim()
          : DEFAULT_FROM_NAME;
      if (!user || !pass) return null;
      return { user, pass, fromName };
    })
    .filter((account): account is EmailAccount => account !== null);
}

function fallbackAccount(): EmailAccount | null {
  const user = process.env.EMAIL_USER?.trim();
  const pass = process.env.EMAIL_PASS?.trim();
  if (!user || !pass) return null;
  return { user, pass, fromName: DEFAULT_FROM_NAME };
}

export function getEmailAccounts(): EmailAccount[] {
  // dotenv often truncates multiline values — collapse whitespace before parse
  const raw = process.env.EMAIL_ACCOUNTS?.replace(/\s+/g, ' ').trim();
  const accounts: EmailAccount[] = [];

  if (raw) {
    try {
      accounts.push(...parseAccountsJson(raw));
    } catch (error) {
      console.error('Failed to parse EMAIL_ACCOUNTS:', error);
    }
  }

  if (accounts.length === 0) {
    const single = fallbackAccount();
    if (single) accounts.push(single);
  }

  // Deduplicate by user (case-insensitive)
  const seen = new Set<string>();
  return accounts.filter((account) => {
    const key = account.user.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function requireEmailAccounts(): EmailAccount[] {
  const accounts = getEmailAccounts();
  if (accounts.length === 0) {
    throw new Error(
      'No email accounts configured. Set EMAIL_ACCOUNTS (JSON) or EMAIL_USER + EMAIL_PASS.'
    );
  }
  return accounts;
}

export type PublicSenderAccount = {
  user: string;
  fromName: string;
};

/** Safe for the browser — never includes passwords */
export function getPublicSenderAccounts(): PublicSenderAccount[] {
  return getEmailAccounts().map(({ user, fromName }) => ({ user, fromName }));
}

export function findEmailAccount(user: string): EmailAccount | undefined {
  const key = user.trim().toLowerCase();
  return getEmailAccounts().find((account) => account.user.toLowerCase() === key);
}
