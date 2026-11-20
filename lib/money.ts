/** Largest amount one expense or payment can be, in cents ($100,000.00). */
export const MAX_AMOUNT_CENTS = 10_000_000;

/**
 * Turns what someone typed into whole cents: "12", "12.5", "12.50", "$1,234.56".
 * Returns null for anything that is not a plain positive amount of at most two decimals, for zero, and for
 * anything over 100,000.00. All money in the app is whole cents; amounts are never floating point.
 */
export function parseAmount(text: string): number | null {
  const t = text.trim();
  const m = /^\$?\s*(\d{1,3}(?:,\d{3})+|\d*)(?:\.(\d{1,2}))?$/.exec(t);
  if (!m) return null;
  const whole = m[1].replace(/,/g, "");
  const frac = m[2] ?? "";
  if (whole === "" && frac === "") return null; // "$", "." and the empty string
  if (whole.length > 7) return null; // far over the limit; also keeps Number() exact
  const cents = (whole === "" ? 0 : Number(whole)) * 100 + (frac === "" ? 0 : Number(frac.padEnd(2, "0")));
  return cents >= 1 && cents <= MAX_AMOUNT_CENTS ? cents : null;
}

/** "$1,234.56" for 123456 cents in USD. Other currencies use their own symbol. */
export function formatMoney(cents: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
}

/** "46.67" style text for an amount input, from cents. */
export function centsToInput(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** The currency's symbol on its own ("$", "R$", "€"), for the amount field. */
export function currencySymbol(currency = "USD"): string {
  const part = new Intl.NumberFormat("en-US", { style: "currency", currency }).formatToParts(0).find((p) => p.type === "currency");
  return part?.value ?? currency;
}

/**
 * Splits an amount evenly: everyone gets the same whole cents and the leftover cents go one each to the first
 * people, in the order given. The shares always add up to the amount exactly. The database does the same,
 * ordering by user id, so pass the ids already sorted to match it.
 */
export function splitEvenly(amountCents: number, people: number): number[] {
  if (people < 1) return [];
  const each = Math.floor(amountCents / people);
  const extra = amountCents - each * people;
  return Array.from({ length: people }, (_, i) => each + (i < extra ? 1 : 0));
}
