/**
 * True when the account hasn't accepted the version of a document (the
 * privacy notice, the terms of service) that the server currently serves.
 */
export function needsConsent(status: { accepted_version?: string; current_version: string }): boolean {
  return status.accepted_version !== status.current_version;
}
