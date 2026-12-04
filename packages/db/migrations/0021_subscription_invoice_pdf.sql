-- 0021_subscription_invoice_pdf.sql
-- Owner-uploaded subscription tax invoices are PDF-only: the platform owner uploads
-- a ready-made GST invoice PDF per monthly charge (one per billing_charges row,
-- enforced by the existing UNIQUE(charge_id)). The displayed amounts are derived
-- server-side from the charge + the enterprise's GST rate, and the invoice number
-- is NOT captured (it lives on the PDF itself). Relax invoice_no to optional so a
-- PDF-only record is valid. taxable/gst/total/invoice_date are still populated
-- (auto-derived), and their_gstin/hsn_sac/uploaded_by were already nullable.
alter table subscription_invoices alter column invoice_no drop not null;
