/** The normalized key used to match a vendor across transactions and rules. */
export function toMerchantKey(merchant: string): string {
  return merchant.trim().replace(/\s+/g, ' ').toLowerCase();
}
