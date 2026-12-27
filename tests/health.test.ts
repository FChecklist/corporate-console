import { expect, test } from "bun:test";
import { onRequest } from "../functions/health";

test("health answers ok and nothing more", async () => {
  const r = await onRequest();
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ ok: true, product: "corporate-console" });
});
