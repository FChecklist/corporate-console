// 0.4.10: a link into the console may say which currency to show on the pay step: ?currency=INR or ?currency=USD (e.g. from a page for India or for the USA).
// The console keeps it for this browser session and passes it on to the game it opens (&currency=...), whose pay step preselects it. The host can still switch on the pay
// screen; without the word the pay step uses the visitor's country (INR in India, US$ elsewhere). The person always reads "US$", never the code USD.
export const CURRENCY_KEY = "cg-currency";
export const CURRENCIES = ["INR", "USD"];
export const currencyLabel = (c) => (c === "USD" ? "US$" : c === "INR" ? "₹ INR" : "");
/** INR, USD or null from an address's question part (case does not matter: inr, usd, US$ too) */
export function entryCurrency(search) {
  let v = "";
  try { v = String(new URLSearchParams(search || "").get("currency") || "").trim().toUpperCase(); } catch { return null; }
  if (v === "US$") v = "USD";
  return CURRENCIES.includes(v) ? v : null;
}
const store = (s) => s || (typeof sessionStorage !== "undefined" ? sessionStorage : null);
/** the currency asked for on entry is remembered for this session (an entry without one keeps the earlier choice) */
export function rememberEntryCurrency(search, storage) {
  const c = entryCurrency(search), st = store(storage);
  if (c && st) { try { st.setItem(CURRENCY_KEY, c); } catch { /* storage refused: this visit only */ } }
  return c || savedCurrency(st);
}
export function savedCurrency(storage) {
  const st = store(storage);
  try { const c = st && st.getItem(CURRENCY_KEY); return CURRENCIES.includes(c) ? c : null; } catch { return null; }
}
/** the game's one-time address with the currency added (unchanged when none was asked for) */
export const withCurrency = (url, c) => (c && CURRENCIES.includes(c) ? url + (url.includes("?") ? "&" : "?") + "currency=" + c : url);
/** 0.4.11: the host's own choice on Billing (INR or US$) is kept for this browser session, in the same place as the choice a link made on entry */
export function saveCurrency(c, storage) {
  const st = store(storage);
  if (!CURRENCIES.includes(c) || !st) return false;
  try { st.setItem(CURRENCY_KEY, c); return true; } catch { return false; }
}
