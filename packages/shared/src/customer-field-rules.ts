/**
 * Canonical customer field-format rules — the SINGLE source of truth shared by
 * the API service (`apps/api/src/services/customers.ts`, via
 * `services/customers-shared.ts`) and the web forms
 * (`apps/web/src/features/customers/customer-field-rules.ts`). Both apps re-export
 * these, so the client (UX) and server (the real gate) can never drift apart.
 *
 * - Names & address free-text allow letters (any script, incl. accented) +
 *   combining marks, digits, spaces and the business punctuation `. , - & ' / ( )`.
 *   They reject `< > " ; \ { } $ @ #` and emojis, so "O'Brien" and
 *   "A & B Traders Pvt. Ltd." pass but emoji/symbols don't.
 * - GST / PAN are upper-cased before matching (canonical form).
 */
export const CUSTOMER_TEXT_RE = /^[\p{L}\p{M}0-9 .,&'()/-]+$/u;
export const CUSTOMER_GST_RE = /^[0-9A-Z]{15}$/;
export const CUSTOMER_PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const CUSTOMER_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const CUSTOMER_TEXT_MSG = "Use only letters, numbers, spaces and . , - & ' / ( ).";
export const CUSTOMER_GST_MSG = "GST number must be 15 characters (A–Z, 0–9).";
export const CUSTOMER_PAN_MSG = "Enter a valid 10-character PAN (e.g. ABCDE1234F).";
export const CUSTOMER_EMAIL_MSG = "Enter a valid email address.";

/** Canonical stored form of a GST/PAN: trimmed + upper-cased; blank → `null`. */
export const normalizeCustomerCode = (v: string | null | undefined): string | null => {
  const t = v?.trim();
  return t ? t.toUpperCase() : null;
};

/** True when free-text (name / address) holds only allowed characters. */
export const isCustomerText = (v: string): boolean => CUSTOMER_TEXT_RE.test(v);
/** True when a GST string is well-formed (case-insensitive). */
export const isCustomerGst = (v: string): boolean => CUSTOMER_GST_RE.test(v.trim().toUpperCase());
/** True when a PAN string is well-formed (case-insensitive). */
export const isCustomerPan = (v: string): boolean => CUSTOMER_PAN_RE.test(v.trim().toUpperCase());
/** True when an email string is well-formed. */
export const isCustomerEmail = (v: string): boolean => CUSTOMER_EMAIL_RE.test(v);
