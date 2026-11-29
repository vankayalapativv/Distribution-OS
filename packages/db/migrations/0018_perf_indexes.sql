-- Perf: back the hot mobile/API filters with indexes. Both tables are small
-- today (seq scans are sub-ms), so this is insurance against degradation as the
-- data grows — not a change in behaviour.

-- Every dues path filters `invoices where outstanding_amount > 0` (per customer):
-- getMyDuesSummary, listMyDuesCustomers, getAdminDuesSummary, the /beats/today
-- lateral, and the dues cron. A partial index keeps it to the unpaid rows only.
-- (customer_opening_balances already has the twin partial index.)
create index if not exists invoices_customer_outstanding_idx
  on invoices (customer_id)
  where outstanding_amount > 0;

-- order_items is joined by order_id on every order write (fulfilment recompute)
-- and the targets per-segment aggregate, but the FK created no backing index.
create index if not exists order_items_order_id_idx
  on order_items (order_id);
