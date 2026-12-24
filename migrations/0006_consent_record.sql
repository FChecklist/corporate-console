-- CORP_TAMBOLA / console 0.5.5 / WO-09 / 24 Dec 2026. Owner decision D-24 (answer A): proof without boxes.
-- There is no tick box on sign-in. When a person presses "Get your code" under the sign-in sentence, the server keeps
-- which version of that sentence was shown, the sha256 of its exact text and the time; the sign-in time is added once the code or link is used.
-- No extra personal data: the key is the e-mail hash the console already keeps. No IP, no device, no name, no e-mail.
-- The rows go with the sign-in e-mail (365 days after the last sign-in, or Close my account); a showing never followed by a sign-in goes after a day.
-- The code also makes this table on first use (functions/_lib/consent-record.ts), so applying this file is a repo step, not a precondition.
CREATE TABLE IF NOT EXISTS consent_record (
  email_hash TEXT NOT NULL,          -- sha256('email|' + e-mail), the same join key as console_email
  kind TEXT NOT NULL,                -- 'signin'
  doc_version TEXT NOT NULL,         -- the version id of the sentence shown, for example signin-2026-11-01
  text_sha256 TEXT NOT NULL,         -- sha256 of the exact sentence shown
  shown_ms INTEGER NOT NULL,         -- the last time it was shown and the person pressed Get your code
  first_ms INTEGER,                  -- the first sign-in that followed it
  last_ms INTEGER,                   -- the latest sign-in that followed it
  PRIMARY KEY (email_hash, kind, doc_version, text_sha256)
);
