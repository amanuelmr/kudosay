import type { IconName } from '@/components/icon';

/** What a notification is about, from its event type's prefix ("review.received" → review). */
const ICONS: Record<string, IconName> = {
  response: 'reply',
  review: 'star',
  target: 'store',
  evidence: 'receipt',
  claim: 'building',
  report: 'flag',
  privacy: 'shield',
};

export function eventIcon(eventType: string | undefined): IconName {
  const prefix = eventType?.split('.')[0];
  return (prefix && ICONS[prefix]) || 'bell';
}

export type ActivitySection = 'today' | 'yesterday' | 'earlier';

/** Which heading a notification goes under, by the reader's local calendar day. */
export function activitySection(createdAt: string | undefined, now: Date = new Date()): ActivitySection {
  if (!createdAt) return 'earlier';
  const created = new Date(createdAt);
  if (Number.isNaN(created.getTime())) return 'earlier';
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime();
  if (created.getTime() >= startOfToday) return 'today';
  if (created.getTime() >= startOfYesterday) return 'yesterday';
  return 'earlier';
}

export type ActivityRow<T> =
  | { kind: 'section'; section: ActivitySection }
  | { kind: 'item'; item: T; section: ActivitySection };

/**
 * The list as it's drawn: a heading before the first notification of each
 * day group. The feed comes newest first, so each group is contiguous.
 */
export function withSections<T extends { created_at?: string }>(items: T[], now: Date = new Date()): ActivityRow<T>[] {
  const rows: ActivityRow<T>[] = [];
  let current: ActivitySection | undefined;
  for (const item of items) {
    const section = activitySection(item.created_at, now);
    if (section !== current) {
      rows.push({ kind: 'section', section });
      current = section;
    }
    rows.push({ kind: 'item', item, section });
  }
  return rows;
}
