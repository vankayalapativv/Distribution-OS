/**
 * Field-format rules for the customer create + edit forms.
 *
 * Re-exported (aliased to the names these forms already use) from the shared
 * package — the SAME regexes/messages/predicates the API gate runs
 * (apps/api/src/services/customers-shared.ts → @distribution-os/shared). The
 * client checks are UX only (the server is the real gate), so sharing one source
 * keeps them in lock-step by construction instead of by convention.
 */
export {
  CUSTOMER_TEXT_RE as CLEAN_TEXT_RE,
  CUSTOMER_TEXT_MSG as CLEAN_TEXT_MSG,
  CUSTOMER_GST_RE as GST_RE,
  CUSTOMER_GST_MSG as GST_MSG,
  CUSTOMER_PAN_RE as PAN_RE,
  CUSTOMER_PAN_MSG as PAN_MSG,
  CUSTOMER_EMAIL_RE as EMAIL_RE,
  CUSTOMER_EMAIL_MSG as EMAIL_MSG,
  isCustomerText as isCleanText,
  isCustomerGst as isGst,
  isCustomerPan as isPan,
  isCustomerEmail as isEmail,
} from "@distribution-os/shared";
