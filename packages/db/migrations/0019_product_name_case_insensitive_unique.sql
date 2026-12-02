-- 0019 — Case-insensitive product-name uniqueness per enterprise.
--
-- `products_product_name_key` was UNIQUE (enterprise_id, product_name) — CASE
-- SENSITIVE. So "Titan UTTO GL-4" and "Titan Utto GL-4" both got in as separate
-- catalogue masters, splitting one product's stock: the GRN stocked its lots
-- under one master while the batch picker (built from product_packs) offered the
-- pack of the OTHER, empty master → "No batches" on Stock Adjustment even though
-- the stock existed. Replace the constraint with a functional unique index on
-- lower(product_name) so a case-variant can never be created again.
--
-- Safe to apply: a one-off scan confirmed zero case-insensitive duplicates across
-- all enterprises before this migration (the single real case was merged by hand).

BEGIN;

ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_product_name_key;
DROP INDEX IF EXISTS public.products_product_name_key;

CREATE UNIQUE INDEX IF NOT EXISTS products_name_ci_unique
  ON public.products (enterprise_id, lower(product_name));

COMMIT;
