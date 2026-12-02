# Order ↔ Invoice sync & analytics — design discussion (parked)

> Status: **discussion only, no code written/kept.** A delivery-edit guard was
> prototyped during this session and then **reverted** (see "Related aside" at the
> bottom). Pick this up later by answering the quiz in §4.

## 0. The question that started this

> "Ideally the remainder invoice should be linked to the ord-id. If we add/reduce
> items on an invoice, it should reflect back on the original order too — same for
> every invoice tied to an ord-id — so analytics are calculated accordingly."

i.e. should **invoice edits propagate back into the order**, so that order-based
analytics always match what was actually billed?

---

## 1. What is actually linked today (from the codebase)

**a) Invoice → order link already exists, at the header level.**
Every order-linked invoice stores `invoices.order_id`. In the live test both partial
invoices `SA/2026-27/00198` and `SA/2026-27/00199` point at `ORD-0190`.
- Only a standalone **"+ New invoice"** creates its own order — the `origin='invoice'`
  **backing order** (e.g. `ORD-0189`), which exists solely to carry that invoice.
- A **Create-Invoice-from-order** never creates an order; it links to the real one.

**b) The line-level link is `invoice_line_allocations`, not the order's own lines.**
When an invoice bills a line that came from the order, it writes an allocation row:
*order_item ↔ invoice ↔ qty*. That is the ledger of "how much of each order line has
been billed." Partial invoicing is driven off it: `remaining = ordered − allocated`
(`assertWithinOrderRemaining` in `apps/api/src/services/invoicing.ts`).

**c) `order_items` is a frozen snapshot of the original demand.**
Editing an **order-linked** invoice does **NOT** touch `order_items`
(`editGeneratedInvoice`: the `isBacking ? [...] : []` block only rebuilds items for a
**backing** order). So:
- Reduce a qty on the invoice → the order still shows "6 ordered / 4 billed / 2 remaining."
- Add a SKU not on the order → it becomes an **ad-hoc line** (`order_item_id = null`,
  **no allocation**). It bills and moves stock but the order never learns about it.
- Only a **standalone invoice's backing order** gets deleted+rebuilt to mirror the invoice.

---

## 2. Why this matters — analytics read from TWO different truths

Different reports deliberately read from different places:

| Analytic | Reads from | Reflects invoice edits / ad-hoc lines? |
|---|---|---|
| **SE oil target actuals** (per-segment litres) | `order_items` (ordered, by `order_date`) — `getOilActuals` in `services/targets.ts` | **No** — ordered quantities only |
| Order brand/segment mix, order counts | `order_items` (`services/dashboard-metrics.ts`, `dashboard-analytics.ts`) | **No** |
| **Sold Oil** (dashboard) | delivered invoices + `delivery_run_stops` (`metrics_delivered`) | **Yes** |
| **SKU analytics** (billed) | `invoices.line_items` | **Yes** |
| Bearing actuals (targets) | invoices (billed) | **Yes** |
| Outstanding / collections | invoices | **Yes** |

So **order-based** analytics reflect what the SE *booked*; **invoice/delivery-based**
analytics reflect what was *actually billed/shipped*. When billing diverges from the
order (reduce a qty, or add an ad-hoc SKU), the two sets legitimately disagree and the
order-based numbers do not move.

**Whether that is "wrong" depends entirely on what an order is meant to represent** —
which is the open decision below.

---

## 3. The core tension

- **Model A — order = immutable demand snapshot** (closest to today). The order is the
  SE's booking; invoices allocate against it; the gap between ordered / billed /
  delivered is meaningful and kept visible (partially_invoiced, short-close, remaining).
- **Model B — order = living doc that always equals the sum of its invoices.** Every
  invoice edit rewrites the order lines so order and invoices never disagree; a single
  number drives all analytics, but the "ordered vs fulfilled" signal is lost.

---

## 4. Open questions to resume with (answer as a quiz)

**Q1 — What is an "order" in the business?**
- (a) Firm **demand snapshot** — fulfil fully/partially, keep the ordered-vs-billed-vs-shortfall gap. *(≈ today)*
- (b) **Living doc = sum of invoices** — every invoice edit rewrites the order lines.
- (c) Order is just a **draft** — once invoicing starts the invoice is the only truth.

**Q2 — For SE performance, which number is "the sale" to credit?**
- (a) **Ordered** (booked) — *today's oil target actuals.*
- (b) **Billed** (invoiced) — matches SKU analytics; makes oil consistent with bearings.
- (c) **Delivered** — matches today's "Sold Oil."
- (d) **Keep all three** as separate numbers by design.

**Q3 — Invoice bills LESS than ordered and the rest is never billed (4 of 6):**
- (a) **Keep the shortfall visible** — order stays 6 ordered / 4 billed / 2 unfulfilled. *(≈ today)*
- (b) **Shrink order to billed** — order collapses to 4; no "unfulfilled" concept.

**Q4 — Someone adds a SKU at invoice time that was NOT on the order:**
- (a) **Push it onto the order** — order grows to match.
- (b) **Block it** — force editing the order first.
- (c) **Keep it invoice-only** — ad-hoc bill-only line. *(≈ today)*

**Q5 — Where did this bite?** A specific report that looked wrong, or a specific order
whose edit didn't show up? (Tells us which truth you actually want to drive off.)

**Q6 — "Reflect back to the ord-id"** — did you mean the order's **line items /
quantities** should change, or were you unsure the **header link** even existed?
(Header link: confirmed it exists.)

---

## 5. Related aside — the delivery edit-guard (reverted)

Separately this session we found that a **fully-delivered** generated invoice was still
editable (only payments/cancel/no-godown blocked it). A guard was prototyped in
`loadEditableInvoice` + `getGeneratedInvoiceForEdit` (block edit once a
`delivery_run_stops` row references the invoice) and verified live, **but it has been
reverted** at your request. Revisit if we still want it after the above is settled.

### Live test data created on the demo tenant (for reference / optional cleanup)
- Order `ORD-0190` (Fuchs Titan GT1 5W-30 ×6) + invoices `SA/2026-27/00198` (×4),
  `SA/2026-27/00199` (×2); a manual delivery run/stop delivered `00198`.
- Earlier standalone invoice `SA/2026-27/00197` (backing order `ORD-0189`) created & edited.
- These remain in the demo DB. Say the word if you want them cleaned up.
