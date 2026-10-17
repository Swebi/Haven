/*
 * The "last 4 only" rule lives here and nowhere else.
 *
 * Bank alerts name an account or card by its last 4 digits ("account ending 1234", "XX1234").
 * We never have, store, log or return more than those 4 digits, and never CVV, expiry or PIN data.
 * - sanitizeLast4: every parser passes its captured account/card text through it.
 * - redactSensitive: everything stored or logged from raw email text passes through it. It also
 *   masks OTP, PIN, CVV and expiry values, which must never be stored either.
 */

/** "ending 1234", "ending in 1234", "ending with 1234", "XX1234", "x1234", "**1234", "1234". */
const MASKED_LAST4 = /^(?:ending\s+(?:in\s+|with\s+)?)?[x*•]*\s?(\d{4})$/i;

/**
 * Captured account or card text in, exactly four digits (or null) out. Anything with more than
 * four digits is not a masked number, so it returns null rather than passing digits onward.
 */
export function sanitizeLast4(text: string | null | undefined): string | null {
  if (!text) return null;
  return MASKED_LAST4.exec(text.trim())?.[1] ?? null;
}

/**
 * A run of 13 or more digits, optionally grouped with single spaces or dashes ("4-4-4-4").
 * 12-digit UPI references, amounts and dates stay intact.
 */
const LONG_DIGIT_RUN = /(?<!\d)\d(?:[ -]?\d){12,}(?!\d)/g;

/**
 * A short secret code right after its label: "OTP is 482913", "PIN: 4821", "CVV 123".
 * Up to 20 non-digit characters may sit between them, so "OTP for the transaction of INR 999"
 * (an amount, further away) is left alone.
 */
const SECRET_CODE =
  /\b(otp|one[\s-]?time[\s-]?password|m?pin|cvv|cvc)\b([^0-9]{0,20})(\d{3,8})(?!\d)/gi;

/** A card expiry date after its label: "expiry 08/29", "valid thru 08-2029". */
const EXPIRY_DATE = /\b(expiry|expires|exp|valid\s?thru)\b([^0-9]{0,20})\d{1,2}\s?[/-]\s?\d{2,4}/gi;

/**
 * Applied to everything stored or logged from raw email text:
 * - a long digit run (a possible card or account number) becomes "••••" + its last 4;
 * - an OTP, PIN, CVV or expiry date becomes "••••".
 */
export function redactSensitive(text: string): string {
  return text
    .replace(LONG_DIGIT_RUN, (run) => `••••${run.replace(/\D/g, '').slice(-4)}`)
    .replace(SECRET_CODE, '$1$2••••')
    .replace(EXPIRY_DATE, '$1$2••••');
}
