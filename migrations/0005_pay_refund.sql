-- A paid game cancelled before its start: its payment comes back as Moneypenny Credits (owner ruling, 5 Dec 2026; functions/_lib/cancel-credit.ts).
-- pay_refund: ONE row per game whose credits the console asked Moneypenny to return. No money and no e-mail here: the game, the hold Moneypenny captured for it, and how far the return got.
CREATE TABLE IF NOT EXISTS pay_refund (
  order_ref TEXT PRIMARY KEY,   -- GAME-<game>-<game id>, the same id as pay_order
  email_hash TEXT NOT NULL,
  game TEXT NOT NULL,
  eid TEXT NOT NULL,
  hold_id TEXT,                 -- Moneypenny's captured hold for this game
  state TEXT NOT NULL,          -- due (asked, not confirmed yet: tried again) | returned (final, never asked again) | void (the game was on again before the call: nothing returned, looked at again)
                                -- | reopened_after_return (a FAULT for the owner: the credits came back and the game is on again; GET /stats/pay-faults)
  tries INTEGER NOT NULL DEFAULT 0,
  next_ms INTEGER NOT NULL,     -- the earliest time of the next try (also a one-minute lease while a run works on it)
  credits INTEGER,              -- what Moneypenny said it returned
  expires_ms INTEGER,           -- the valid-until date Moneypenny gave the returned credit (never worked out by the console)
  created_ms INTEGER NOT NULL,
  returned_ms INTEGER,
  fault_ms INTEGER              -- when the game was seen back on after its credits came back
);
CREATE INDEX IF NOT EXISTS pay_refund_due ON pay_refund(state, next_ms);
CREATE INDEX IF NOT EXISTS pay_refund_who ON pay_refund(email_hash, state);
-- pay_check: one turn mark per payment note: WHEN it is next looked at (next_ms). Only notes whose time has come are ever read, by index (audit 047-B H1, M4):
-- a game that is over, cancelled after its start, or past a day after its start is set far ahead and never read again. next_ms is set back to now whenever a pay step
-- touches the note or Moneypenny says the game is paid. Payment notes and these rows are kept for ever (owner decision, 5 Dec 2026).
CREATE TABLE IF NOT EXISTS pay_check (
  order_ref TEXT PRIMARY KEY,
  email_hash TEXT NOT NULL,
  game TEXT NOT NULL,
  eid TEXT NOT NULL,
  next_ms INTEGER NOT NULL,     -- the earliest time the note is looked at again
  checked_ms INTEGER            -- when it was last really looked at (NULL: not yet)
);
CREATE INDEX IF NOT EXISTS pay_check_due ON pay_check(next_ms);
CREATE INDEX IF NOT EXISTS pay_check_pair ON pay_check(email_hash, game, next_ms);
-- pay_mark: small kept values of the sweep (k='seed': the created_ms up to which every pay_order note has a turn mark). Not the rate table: that one is cleared every day.
CREATE TABLE IF NOT EXISTS pay_mark (
  k TEXT PRIMARY KEY,
  v INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS pay_order_made ON pay_order(created_ms);
