// PAY-FIX-1 round 6 (PAY1-B5 CC-M1, CC-M2), console 0.4.18, 19 Dec 2026.
// CC-M1: a refusal after a payment window (confirm, payee confirm, check) must show the unclear words for EVERY code,
// because Moneypenny refuses after the Razorpay capture. Before any capture (pay, buy) a refusal keeps its own message.
// CC-M2: the payee page shows "on its way" only for a successful answer; a failed confirm with no message gets the unclear
// words, and its call has a 30-second timeout (same as the game pack).
// Run: bun test tests/payfix6-round6.test.ts. These fail on the round-5 head 47c7cd9 (softError had no window rule, pay-link.js had no timeout).
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { softError } from "../functions/_lib/pay-core";

// The exact unclear words, copied from MSG.unclear in functions/_lib/pay-core.ts.
const UNCLEAR = "Your payment could not be confirmed. Please do not pay again. If money was taken, your credits will be added automatically. If they are not there after a while, contact support with your order number.";
const body = async (r: Response) => (await r.json()) as { ok: boolean; error: string; message: string };

const REFUSALS = ["payer_mismatch", "price_changed", "already_paid", "game_ref_used", "account_frozen", "no_item", "no_pack_covers", "link_expired", "no_link", "order_mismatch", "rail_unavailable", "some_unknown_code"];

test("CC-M1: after a payment window every refusal gets the unclear words (no second-payment invitation)", async () => {
  for (const code of REFUSALS) {
    const b = await body(softError(code, "window"));
    expect({ code, message: b.message }).toEqual({ code, message: UNCLEAR });
  }
});

test("CC-M1: the unclear words say money may have been taken, not to pay again without help, and how to get help", () => {
  expect(UNCLEAR).toContain("Please do not pay again");
  expect(UNCLEAR).toContain("If money was taken");
  expect(UNCLEAR).toContain("contact support with your order number");
  expect(UNCLEAR).not.toMatch(/\bI\b|\bmy\b|\bwe\b/);
});

test("CC-M1: before any capture a refusal keeps its own message (payer_mismatch on pay is the e-mail words, not the unclear words)", async () => {
  const b = await body(softError("payer_mismatch", false));
  expect(b.error).toBe("payer");
  expect(b.message).toContain("different e-mail address");
});

test("CC-M2: the payee page uses the unclear words for a failed confirm with no message, and has a 30-second call timeout", () => {
  const src = readFileSync(join(import.meta.dir, "../public/pay-link.js"), "utf8");
  // the timeout inside the payee call() (same limit as zc-flow.js payCall)
  expect(src).toContain("AbortSignal.timeout(30000)");
  // the confirm fallback: "on its way" only for a successful answer; otherwise the unclear words
  expect(src).toContain("(r.status >= 200 && r.status < 300 && r.j && r.j.ok ? PENDING : UNCLEAR)");
  expect(src).not.toContain('(r.j && r.j.message) || PENDING; watch();');
});
