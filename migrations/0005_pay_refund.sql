-- A paid game cancelled before its start: its payment comes back as Moneypenny games credit (owner ruling, 5 Dec 2026; functions/_lib/cancel-credit.ts).
-- pay_refund: ONE row per game whose credits the console asked Moneypenny to return. No money and no e-mail here: the game, the hold Moneypenny captured for it, and how far the return got.
CREATE TABLE IF NOT EXISTS pay_refund (
  order_ref TEXT PRIMARY KEY,   -- GAME-<game>-<game id>, the same id as pay_order
  email_hash TEXT NOT NULL,
  game TEXT NOT NULL,
  eid TEXT NOT NULL,
  hold_id TEXT,                 -- Moneypenny's captured hold for this game
  state TEXT NOT NULL,          -- due (asked, not confirmed yet: tried again) | returned (final, never asked again)
  tries INTEGER NOT NULL DEFAULT 0,
  next_ms INTEGER NOT NULL,     -- the earliest time of the next try (also a one-minute lease while a run works on it)
  credits INTEGER,              -- what Moneypenny said it returned
  created_ms INTEGER NOT NULL,
  returned_ms INTEGER
);
CREATE INDEX IF NOT EXISTS pay_refund_due ON pay_refund(state, next_ms);
CREATE INDEX IF NOT EXISTS pay_refund_who ON pay_refund(email_hash, state);
