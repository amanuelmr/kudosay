export const CLAIM_ROLES = ['owner', 'manager', 'representative'] as const;
export type ClaimRole = (typeof CLAIM_ROLES)[number];

export const MAX_CLAIM_CONTACT = 100;
export const MAX_CLAIM_NOTE = 1500;

export type ClaimDetails = { role: ClaimRole; contact: string; note: string };

/**
 * The API takes a verification method and free text, so the form's fields are
 * written into the message. In English: moderators read it.
 */
export function claimBody({
  role,
  contact,
  note,
}: ClaimDetails): { method: 'phone' | 'email'; message: string } {
  const lines = [`Role: ${role}`, `Contact: ${contact.trim()}`];
  if (note.trim()) lines.push('', note.trim());
  return { method: contact.includes('@') ? 'email' : 'phone', message: lines.join('\n') };
}
