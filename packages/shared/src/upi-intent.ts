/**
 * Build an OPEN-AMOUNT UPI payment intent for the invoice payment QR.
 *
 * Deliberately carries NO `am=` parameter: whoever scans is free to send any
 * amount (owner decision). The intent pre-fills only the payee (`pa`), the payee
 * name (`pn`), the currency (`cu=INR`) and a note (`tn`, the invoice number).
 * Re-adding `am=` would lock the QR to a fixed amount again — a product change,
 * not a tidy-up. The accompanying unit test guards this shape.
 */
export function buildUpiIntent(upiId: string, payeeName: string, invoiceNumber: string): string {
  return `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payeeName)}&cu=INR&tn=${encodeURIComponent(invoiceNumber)}`;
}
