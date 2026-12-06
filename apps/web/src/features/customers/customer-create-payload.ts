import { z } from "zod";
import { formatIndianPhone } from "@/lib/form";
import { CUSTOMER_TYPE_OPTIONS } from "./customer-segment-picker";
import {
  CLEAN_TEXT_MSG,
  GST_MSG,
  PAN_MSG,
  EMAIL_MSG,
  isCleanText,
  isGst,
  isPan,
  isEmail,
} from "./customer-field-rules";

export interface CustomerFormMeta {
  customerType: string;
  segments: string[];
  salesExecutiveId: string;
}

const TYPE_VALUES = CUSTOMER_TYPE_OPTIONS.map((o) => o.value);
const digits = (v: string) => v.replace(/\D/g, "");
const isTenDigit = (v: string) => digits(v).length === 10;

/** Trimmed-string field that becomes `null` when blank (optional fields). */
const optionalTrimmed = z
  .string()
  .trim()
  .transform((v) => (v.length > 0 ? v : null));

/** Required free-text (name / address) that also bans symbols & emoji. */
const requiredCleanText = (emptyMsg: string) =>
  z
    .string()
    .trim()
    .min(1, emptyMsg)
    .refine(isCleanText, CLEAN_TEXT_MSG);

/** Optional free-text that bans symbols & emoji when present (→ null when blank). */
const optionalCleanText = optionalTrimmed.refine(
  (v) => v === null || isCleanText(v),
  CLEAN_TEXT_MSG,
);

/** A required rupee/day count — a blank box is "required", not 0. */
const requiredNonNegativeNumber = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `Enter the ${label}.`)
    .refine((v) => Number.isFinite(Number(v)), `Enter a valid ${label}.`)
    .transform((v) => Number(v))
    .refine((n) => n >= 0, `${label[0].toUpperCase()}${label.slice(1)} can't be negative.`);

/**
 * Client-side Zod schema for the Add-customer form. Validates the raw form
 * inputs (FormData strings + the controlled meta) and TRANSFORMS them into the
 * exact `POST /customers` body — one source of truth for both guard + shape.
 * Mirrors the server's mandatory-field + phone rules (the API re-validates and
 * owns duplicate-phone / active-SE checks) and adds friendly, field-named
 * messages so the user sees the problem before the round-trip. `addressState`
 * is required here (the web form marks it required), though the API treats it
 * as optional.
 */
export const customerCreateSchema = z
  .object({
    salesExecutiveId: z.string().trim().min(1, "Assign the customer to a sales executive."),
    legalName: requiredCleanText("Enter the customer's legal name."),
    tradeName: optionalCleanText,
    customerName: optionalCleanText,
    customerType: z
      .string()
      .trim()
      .refine((v) => TYPE_VALUES.includes(v), "Select a customer type."),
    segments: z.array(z.string()).min(1, "Select at least one segment."),
    phone: z.string().refine(isTenDigit, "Enter a valid 10-digit phone number."),
    alternativePhone: z
      .string()
      .trim()
      .refine((v) => v === "" || isTenDigit(v), "Enter a valid 10-digit alternative phone number.")
      .transform((v) => formatIndianPhone(v)),
    gstNumber: optionalTrimmed.refine((v) => v === null || isGst(v), GST_MSG),
    panNumber: optionalTrimmed.refine((v) => v === null || isPan(v), PAN_MSG),
    aadharNumber: optionalTrimmed,
    addressStreet: requiredCleanText("Enter the street / area."),
    addressCity: requiredCleanText("Enter the city."),
    addressState: requiredCleanText("Enter the state."),
    addressPincode: z
      .string()
      .trim()
      .refine((v) => /^\d{6}$/.test(v), "Enter a valid 6-digit pincode."),
    email: optionalTrimmed.refine((v) => v === null || isEmail(v), EMAIL_MSG),
    creditLimit: requiredNonNegativeNumber("credit limit"),
    creditDays: requiredNonNegativeNumber("credit days"),
  })
  .transform((v) => ({
    salesExecutiveId: v.salesExecutiveId,
    legalName: v.legalName,
    tradeName: v.tradeName,
    customerName: v.customerName,
    customerType: v.customerType,
    segment: v.segments.join(","),
    // phone passed isTenDigit, so formatIndianPhone always yields a value here.
    phone: formatIndianPhone(v.phone) ?? "",
    alternativePhone: v.alternativePhone,
    gstNumber: v.gstNumber,
    panNumber: v.panNumber,
    aadharNumber: v.aadharNumber,
    addressStreet: v.addressStreet,
    addressCity: v.addressCity,
    addressState: v.addressState,
    addressPincode: v.addressPincode,
    email: v.email,
    creditLimit: v.creditLimit,
    creditDays: v.creditDays,
  }));

export type CustomerCreatePayload = z.infer<typeof customerCreateSchema>;

/** Per-field validation messages, keyed by the form field name (e.g. `legalName`,
 *  `phone`, `addressState`, `segments`, `salesExecutiveId`). */
export type CustomerFieldErrors = Partial<Record<keyof CustomerCreatePayload | "segments", string>>;

/** Validate + build the POST body from the form. Returns the typed payload, or a
 *  map of per-field messages (first issue per field) for inline display. */
export function parseCustomerForm(
  fd: FormData,
  meta: CustomerFormMeta,
): { ok: true; payload: CustomerCreatePayload } | { ok: false; errors: CustomerFieldErrors } {
  const str = (k: string) => String(fd.get(k) ?? "");
  const result = customerCreateSchema.safeParse({
    salesExecutiveId: meta.salesExecutiveId,
    legalName: str("legalName"),
    tradeName: str("tradeName"),
    customerName: str("customerName"),
    customerType: meta.customerType,
    segments: meta.segments,
    phone: str("phone"),
    alternativePhone: str("alternativePhone"),
    gstNumber: str("gstNumber"),
    panNumber: str("panNumber"),
    aadharNumber: str("aadharNumber"),
    addressStreet: str("addressStreet"),
    addressCity: str("addressCity"),
    addressState: str("addressState"),
    addressPincode: str("addressPincode"),
    email: str("email"),
    creditLimit: str("creditLimit"),
    creditDays: str("creditDays"),
  });
  if (result.success) return { ok: true, payload: result.data };
  const errors: CustomerFieldErrors = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? "") as keyof CustomerFieldErrors;
    if (key && !(key in errors)) errors[key] = issue.message;
  }
  return { ok: false, errors };
}
