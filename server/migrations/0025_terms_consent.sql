-- Which terms of service each account accepted, and when. Accounts created
-- before the terms existed have neither; the app asks them to accept the
-- terms on next sign-in, as it does for the privacy notice (0023).

ALTER TABLE users ADD COLUMN terms_version text;
ALTER TABLE users ADD COLUMN terms_accepted_at timestamptz;
