/** Days after apply before an unreplied application is marked follow-up due */
export const FOLLOW_UP_AFTER_DAYS = 3;

export function getFollowUpCutoff(now = new Date()): Date {
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - FOLLOW_UP_AFTER_DAYS);
  return cutoff;
}
