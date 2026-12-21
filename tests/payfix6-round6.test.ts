// PAY-FIX-1 round 6 (PAY1-B5 CC-M1, CC-M2), updated for round 10 (audits PAY1-A9, PAY1-B9), console 0.4.18.
// CC-M1 (round 10): the words follow the route. After a payment window (confirm, payee confirm, check) every refusal gets the payment-claim words,
// except the no-credit help words and "already paid". On a read route (no capture) the accurate refusal words or the no-claim words are used.
// CC-M2: the payee page shows the claim only for a failed confirm; a failed look or start gets the no-claim words; its call has a 30-second timeout.
// Run: bun test tests/payfix6-round6.test.ts.
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { softError, MSG } from "../functions/_lib/pay-core";

// The exact words, copied from MSG in functions/_lib/pay-core.ts (the words scan checks every client copy against MSG).
const CLAIM = "Your payment could not be confirmed. Please do not pay again. If money was taken and no credits appear, contact support and say which game.";
const NO_CREDIT = "Your payment needs help. Please do not pay again. Contact support and say which game.";
const NOT_NOW = "Payment is not available just now. The game stays as it is.";
const body = async (r: Response) => (await r.json()) as { ok: boolean; error: string; message: string };

const REFUSALS = ["payer_mismatch", "price_changed", "already_paid", "game_ref_used", "account_frozen", "no_item", "no_pack_covers", "link_expired", "no_link", "order_mismatch", "rail_unavailable", "some_unknown_code"];

test("CC-M1 (round 10): after a payment window every refusal gets the payment-claim words, except the help words and 'already paid'", async () => {
  for (const code of REFUSALS) {
    const b = await body(softError(code, "window"));
    const want = code === "payer_mismatch" || code === "order_mismatch" ? NO_CREDIT : code === "already_paid" ? MSG.alreadyPaid : CLAIM;
    expect({ code, message: b.message }).toEqual({ code, message: want });
  }
});

test("CC-M1 (round 10): the claim says money may have been taken, not to pay again without help, and how to get help", () => {
  expect(CLAIM).toContain("Please do not pay again");
  expect(CLAIM).toContain("If money was taken and no credits appear");
  expect(CLAIM).toContain("contact support and say which game");
  expect(CLAIM).not.toMatch(/\bI\b|\bmy\b|\bwe\b/);
});

test("round 10: a read route (no capture) gives accurate words, never the claim; a proven start refusal keeps its own words", async () => {
  expect((await body(softError("price_changed", "start"))).message).toBe("The price of this game has just changed. Please check the new amount.");
  expect((await body(softError("payer_mismatch", "read"))).message).toBe("This payment cannot start just now. Please ask for help.");
  expect((await body(softError("link_expired", "read"))).message).toBe("This payment link is not valid any more.");
  expect((await body(softError("some_unknown_code", "read"))).message).toBe(NOT_NOW);
  expect((await body(softError("some_unknown_code", "start"))).message).toBe(CLAIM);
});

test("CC-M2: the payee page uses the claim for a failed confirm and the no-claim words for a failed look or start, and has a 30-second call timeout", () => {
  const src = readFileSync(join(import.meta.dir, "../public/pay-link.js"), "utf8");
  expect(src).toContain("AbortSignal.timeout(30000)"); // the timeout inside the payee call() (same limit as zc-flow.js payCall)
  expect(src).toContain("(r.j && r.j.message) || CLAIM"); // the confirm fallback
  expect(src).toContain("r.j.message || NOTNOW"); // the look's fallback
  expect(src).not.toContain("PENDING");
});
