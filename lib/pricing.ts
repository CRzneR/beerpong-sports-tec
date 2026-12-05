/*
|--------------------------------------------------------------------------
| PREIS VON PRO
|--------------------------------------------------------------------------
*/

export const PRO_PRICE_CENTS = 399;

export const PRO_CURRENCY = "EUR";

export function formatProPrice(locale: "de" | "en"): string {
  const amount = PRO_PRICE_CENTS / 100;

  return new Intl.NumberFormat(locale === "de" ? "de-DE" : "en-IE", {
    style: "currency",
    currency: PRO_CURRENCY,
  }).format(amount);
}

export function proPriceForSchema(): string {
  return (PRO_PRICE_CENTS / 100).toFixed(2);
}
