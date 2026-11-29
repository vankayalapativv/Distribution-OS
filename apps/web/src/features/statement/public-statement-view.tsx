import { formatDate } from "@/lib/format";
import { companyAddressLines } from "@/lib/company";
import { StatementLedgerTable } from "./statement-ledger-table";
import {
  AGEING_CELLS,
  asOnLabel,
  balanceLabel,
  daysLine,
  deltaParts,
  rowTitle,
  rupee2,
} from "./statement-format";
import type { PublicStatement, StatementLedgerRow } from "./statement-types";

/** One mobile ledger card: title + date/ref/days on the left, running balance + delta on the right. */
function LedgerCard({ row }: Readonly<{ row: StatementLedgerRow }>) {
  const delta = deltaParts(row);
  const days = daysLine(row);
  return (
    <div className="flex items-start justify-between gap-3 border-t border-border px-5 py-3.5">
      <div className="min-w-0">
        <p className="text-[14px] font-medium text-foreground">{rowTitle(row)}</p>
        <p className="mt-0.5 text-[12px] text-muted-foreground">
          {formatDate(row.date)}
          {row.vchNo ? ` · ${row.vchNo}` : ""}
        </p>
        {days ? <p className={`mt-0.5 text-[12px] ${days.className}`}>{days.text}</p> : null}
      </div>
      <div className="shrink-0 text-right tabular-nums">
        <p className="text-[14px] font-semibold text-foreground">{balanceLabel(row.balance)}</p>
        {delta ? <p className={`mt-0.5 text-[12px] ${delta.className}`}>{delta.text}</p> : null}
      </div>
    </div>
  );
}

/**
 * Public, no-login customer account statement — responsive like the house design:
 * desktop renders the tabular ledger, phone a stacked-card ledger (no horizontal
 * scroll). Pure presentational server component; IST dates, tabular numerals.
 */
export function PublicStatementView({ data }: Readonly<{ data: PublicStatement }>) {
  const { company, customer, ledger } = data;
  const sellerName = company.legalName || "Account Statement";
  const addressLines = companyAddressLines(company);

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-6 text-foreground sm:py-10 dark:bg-slate-900 print:bg-transparent print:py-0">
      <div className="mx-auto max-w-6xl overflow-hidden rounded-xl border border-border bg-card shadow print:border-0 print:shadow-none">
        {/* Letterhead — always centered, divider below (BDMS) */}
        <header className="border-b border-border px-5 py-5 text-center sm:px-8">
          <p className="text-[18px] font-semibold leading-snug text-foreground">{sellerName}</p>
          {addressLines.length > 0 ? (
            <p className="mt-1.5 whitespace-pre-line text-[12.5px] leading-relaxed text-muted-foreground">
              {addressLines.join("\n")}
            </p>
          ) : null}
          {company.phone || company.gstin ? (
            <p className="mt-2 flex flex-wrap justify-center gap-x-5 gap-y-0.5 text-[12.5px] text-muted-foreground">
              {company.phone ? <span>Ph: {company.phone}</span> : null}
              {company.gstin ? <span>GSTIN: {company.gstin}</span> : null}
            </p>
          ) : null}
        </header>

        {/* Statement heading — centered + stacked on phone, name left / as-on right on desktop */}
        <section className="flex flex-col items-center gap-3 px-5 py-5 text-center sm:px-8 md:flex-row md:items-start md:justify-between md:text-left">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Statement of account
            </p>
            <p className="mt-2 text-[16px] font-semibold text-foreground">{customer.name}</p>
            {customer.city ? <p className="text-[13px] text-muted-foreground">{customer.city}</p> : null}
          </div>
          <div className="text-[13px] text-muted-foreground md:text-right">
            <p>As on {asOnLabel(data.asOf)}</p>
            <p>
              {formatDate(ledger.from)} — {formatDate(ledger.to)}
            </p>
          </div>
        </section>

        {/* Outstanding + ageing — subtly tinted band (BDMS slate-50) */}
        <section className="border-t border-border bg-slate-50 px-5 py-5 dark:bg-slate-900/40 sm:px-8">
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-[14px] font-medium text-muted-foreground">Total outstanding</span>
            <span className="text-[20px] font-semibold tabular-nums text-foreground">
              {rupee2(data.totalOutstanding)}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            {AGEING_CELLS.map((c) => (
              <div key={c.key} className={`rounded-lg border px-3 py-2 ${c.tile}`}>
                <p className="text-[11px] font-normal uppercase tracking-wide text-muted-foreground">{c.label}</p>
                <p className="mt-1 text-[14px] font-semibold tabular-nums text-foreground">
                  {rupee2(data.ageing[c.key])}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Ledger — desktop table. Full-bleed (no side padding) so row bands span
            the card edge-to-edge; the 32px content inset lives on the edge cells. */}
        <section className="hidden pt-4 md:block">
          <div className="overflow-x-auto">
            <StatementLedgerTable ledger={ledger} />
          </div>
        </section>

        {/* Ledger — mobile cards */}
        <section className="md:hidden">
          <div className="flex items-start justify-between gap-3 border-t border-border bg-slate-50 px-5 py-3.5 dark:bg-slate-900/40">
            <div className="min-w-0">
              <p className="text-[14px] font-medium text-foreground">Opening balance</p>
              <p className="mt-0.5 text-[12px] text-muted-foreground">before {formatDate(ledger.from)}</p>
            </div>
            <p className="shrink-0 text-right text-[14px] font-semibold tabular-nums text-foreground">
              {balanceLabel(ledger.openingBalance)}
            </p>
          </div>

          {ledger.rows.map((r) => (
            <LedgerCard key={`${r.date}-${r.type}-${r.vchNo ?? ""}-${r.balance}`} row={r} />
          ))}

          <div className="flex items-baseline justify-between gap-3 border-t border-border bg-slate-50 px-5 py-4 dark:bg-slate-900/40">
            <p className="text-[14px] font-bold text-foreground">
              Closing ({ledger.totals.closingBalance >= 0 ? "Debit" : "Credit"}) balance
            </p>
            <p className="shrink-0 text-right text-[15px] font-bold tabular-nums text-foreground">
              {balanceLabel(ledger.totals.closingBalance)}
            </p>
          </div>
        </section>

        <p className="border-t border-border px-5 py-4 text-center text-[12px] leading-relaxed text-muted-foreground sm:px-8">
          This is a system-generated statement. For any discrepancy, please contact us.
        </p>
      </div>
    </main>
  );
}
