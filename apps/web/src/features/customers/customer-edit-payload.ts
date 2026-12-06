import { indianPhone, nullableFormValue, nullableNumberValue } from "@/lib/form";
import {
  CLEAN_TEXT_MSG,
  EMAIL_MSG,
  GST_MSG,
  PAN_MSG,
  isCleanText,
  isEmail,
  isGst,
  isPan,
} from "./customer-field-rules";

/** Per-field edit errors, keyed by form field name (e.g. `legalName`, `gstNumber`). */
export type CustomerEditErrors = Record<string, string>;

/** The stored values the edit form was prefilled from — the `Customer` record
 *  structurally satisfies this. Used to skip format-checking fields the user
 *  didn't change (so legacy non-conforming data stays editable). */
export interface CustomerFieldBaseline {
  legalName?: string | null;
  tradeName?: string | null;
  customerName?: string | null;
  addressStreet?: string | null;
  addressCity?: string | null;
  addressState?: string | null;
  gstNumber?: string | null;
  panNumber?: string | null;
  email?: string | null;
}

/**
 * Validate an edit payload with the SAME character/format rules as create and the
 * API (customer-field-rules / assertCustomerFieldFormats). Address fields are NOT
 * required on edit — a blank one means "keep the stored value" (server `coalesce`)
 * — so they're only character-checked when the user typed something. legalName is
 * required (the field is marked required).
 *
 * `original` (the prefilled record) makes this CHANGED-field-only, mirroring the
 * API gate: a field whose value is unchanged from what's stored is skipped, so a
 * customer carrying legacy non-conforming data (an old symbol in a name, a
 * malformed GST) stays editable — the form re-sends every prefilled field and we
 * must not block an untouched one. Returns a per-field message map; empty = valid.
 */
export function validateEditPayload(
  body: ReturnType<typeof buildEditPayload>,
  original?: CustomerFieldBaseline,
): CustomerEditErrors {
  const errors: CustomerEditErrors = {};
  // True when the field is being written AND differs (canonically) from stored.
  // No baseline (shouldn't happen in the form) → validate everything present.
  const changed = (
    incoming: string | null,
    stored: string | null | undefined,
    canon: (s: string) => string,
  ): boolean => {
    if (!original) return true;
    return canon(incoming ?? "") !== canon(stored ?? "");
  };
  const asText = (s: string) => s.trim();
  const asCode = (s: string) => s.trim().toUpperCase();

  if (!body.legalName) errors.legalName = "Enter the customer's legal name.";
  else if (changed(body.legalName, original?.legalName, asText) && !isCleanText(body.legalName))
    errors.legalName = CLEAN_TEXT_MSG;

  for (const key of ["tradeName", "customerName", "addressStreet", "addressCity", "addressState"] as const) {
    const v = body[key];
    if (v && changed(v, original?.[key], asText) && !isCleanText(v)) errors[key] = CLEAN_TEXT_MSG;
  }
  if (body.gstNumber && changed(body.gstNumber, original?.gstNumber, asCode) && !isGst(body.gstNumber))
    errors.gstNumber = GST_MSG;
  if (body.panNumber && changed(body.panNumber, original?.panNumber, asCode) && !isPan(body.panNumber))
    errors.panNumber = PAN_MSG;
  if (body.email && changed(body.email, original?.email, asText) && !isEmail(body.email))
    errors.email = EMAIL_MSG;
  return errors;
}

/** Build the PATCH /customers/:id body from the edit form + controlled meta. */
export function buildEditPayload(fd: FormData, meta: { customerType: string; segments: string[] }) {
  return {
    legalName: nullableFormValue(fd, "legalName"),
    tradeName: nullableFormValue(fd, "tradeName"),
    customerName: nullableFormValue(fd, "customerName"),
    customerType: meta.customerType,
    segment: meta.segments.length > 0 ? meta.segments.join(",") : null,
    phone: indianPhone(fd, "phone"),
    alternativePhone: indianPhone(fd, "alternativePhone"),
    gstNumber: nullableFormValue(fd, "gstNumber"),
    panNumber: nullableFormValue(fd, "panNumber"),
    aadharNumber: nullableFormValue(fd, "aadharNumber"),
    addressStreet: nullableFormValue(fd, "addressStreet"),
    addressCity: nullableFormValue(fd, "addressCity"),
    addressState: nullableFormValue(fd, "addressState"),
    addressPincode: nullableFormValue(fd, "addressPincode"),
    addressLandmark: nullableFormValue(fd, "addressLandmark"),
    email: nullableFormValue(fd, "email"),
    creditLimit: nullableNumberValue(fd, "creditLimit"),
    creditDays: nullableNumberValue(fd, "creditDays"),
  };
}
