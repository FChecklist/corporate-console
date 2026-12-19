-- PAY-FIX-1 round 8 (audit PAY1-A7 C-M1): a note that a capturing call was sent for this order.
-- Written BEFORE the call, so a later call on the same order knows a payment may already have been captured.
CREATE TABLE IF NOT EXISTS pay_capture_mark (order_ref TEXT PRIMARY KEY, at_ms INTEGER NOT NULL);
