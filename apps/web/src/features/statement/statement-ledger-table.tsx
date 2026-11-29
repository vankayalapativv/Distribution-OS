import { formatDate } from "@/lib/format";
import { balanceLabel, daysLine, money2, rowTitle } from "./statement-format";
import type { PublicStatement } from "./statement-types";

/** Desktop ledger — the BDMS tabular layout: Date · Particulars · Vch no ·
 *  Debit · Credit · Balance · Paid off, with an opening row and a closing-balance
 *  footer that totals debit/credit. Hidden on mobile (the view shows cards there). */
export function StatementLedgerTable({ ledger }: Readonly<{ ledger: PublicStatement["ledger"] }>) {
  const closing = ledger.totals.closingBalance;
  return (
    <table className="hidden w-full border-collapse text-[14px] md:table [&_td]:pr-4 [&_th]:pr-4 [&_td:first-child]:pl-8 [&_th:first-child]:pl-8 [&_td:last-child]:pr-8 [&_th:last-child]:pr-8">
      <thead>
        <tr className="border-b border-border text-left text-[12px] font-medium uppercase tracking-wide text-muted-foreground">
          <th className="py-2.5 font-medium">Date</th>
          <th className="py-2.5 font-medium">Particulars</th>
          <th className="py-2.5 font-medium">Vch / Invoice No.</th>
          <th className="py-2.5 text-right font-medium">Debit</th>
          <th className="py-2.5 text-right font-medium">Credit</th>
          <th className="py-2.5 text-right font-medium">Balance</th>
          <th className="py-2.5 text-right font-medium">Paid off</th>
        </tr>
      </thead>
      <tbody className="tabular-nums">
        <tr className="border-b border-border/60 bg-slate-50 font-medium text-slate-700 dark:bg-slate-900/40 dark:text-slate-200">
          <td className="py-2.5" colSpan={5}>
            Opening balance (before {formatDate(ledger.from)})
          </td>
          <td className="py-2.5 whitespace-nowrap text-right">{balanceLabel(ledger.openingBalance)}</td>
          <td className="py-2.5" />
        </tr>
        {ledger.rows.map((r) => {
          const days = daysLine(r);
          return (
            <tr key={`${r.date}-${r.type}-${r.vchNo ?? ""}-${r.balance}`} className="border-b border-border/60 align-top">
              <td className="py-2.5 whitespace-nowrap text-muted-foreground">{formatDate(r.date)}</td>
              <td className="py-2.5 font-medium text-foreground">{rowTitle(r)}</td>
              <td className="py-2.5 whitespace-nowrap font-mono text-[12px] text-muted-foreground">{r.vchNo ?? "–"}</td>
              <td className="py-2.5 whitespace-nowrap text-right">{r.debit ? money2(r.debit) : ""}</td>
              <td className="py-2.5 whitespace-nowrap text-right">{r.credit ? money2(r.credit) : ""}</td>
              <td className="py-2.5 whitespace-nowrap text-right font-semibold">{balanceLabel(r.balance)}</td>
              <td className={`py-2.5 whitespace-nowrap text-right text-[12px] font-medium ${days ? days.className : ""}`}>{days ? days.text : ""}</td>
            </tr>
          );
        })}
      </tbody>
      <tfoot className="tabular-nums">
        <tr className="border-t border-border bg-slate-50 font-bold text-foreground dark:bg-slate-900/40">
          <td className="py-3" colSpan={3}>
            Closing ({closing >= 0 ? "Debit" : "Credit"}) balance
          </td>
          <td className="py-3 whitespace-nowrap text-right">{money2(ledger.totals.debit)}</td>
          <td className="py-3 whitespace-nowrap text-right">{money2(ledger.totals.credit)}</td>
          <td className="py-3 whitespace-nowrap text-right">{balanceLabel(closing)}</td>
          <td className="py-3" />
        </tr>
      </tfoot>
    </table>
  );
}
