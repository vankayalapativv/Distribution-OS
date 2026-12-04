"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { SearchSelect } from "@/components/ui/search-select";
import { Shimmer } from "@/components/ui/shimmer";
import { litres, formatDateTime, rupeesExact } from "@/lib/format";
import { errorMessage, type ActionConfig } from "@/lib/api-client";
import { formatMonthYear } from "@/components/form/month-year-field";
import { fetchSkus, fetchStockLookup, packLabel, type LookupBatch, type MovementRow, type StockLookup } from "./stock-api";
import { SkRows } from "./stock-skeletons";

interface ProductOpt { productId: string; productName: string; brand: string | null }

const KIND: Record<MovementRow["kind"], { label: string; cls: string }> = {
  grn: { label: "Stock-in", cls: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" },
  opening: { label: "Opening", cls: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" },
  transfer_in: { label: "Transfer in", cls: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400" },
  transfer_out: { label: "Transfer out", cls: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400" },
  sale: { label: "Sale", cls: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400" },
  sale_reversal: { label: "Reverse", cls: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" },
  adjustment: { label: "Adjust", cls: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400" },
};

/** Small pill showing how many rows a section holds (right side of its header). */
function CountChip({ n }: Readonly<{ n: number }>) {
  return (
    <span className="shrink-0 rounded-full bg-background px-2 py-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground ring-1 ring-inset ring-border">
      {n.toLocaleString("en-IN")}
    </span>
  );
}

function Section({ title, sub, right, children }: Readonly<{
  title: string; sub?: string; right?: React.ReactNode; children: React.ReactNode;
}>) {
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <header className="flex items-center justify-between gap-3 border-b border-border bg-muted/40 px-4 py-2.5">
        <div className="min-w-0 truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
          {sub && <span className="ml-2 font-medium normal-case tracking-normal text-muted-foreground/70">{sub}</span>}
        </div>
        {right}
      </header>
      {children}
    </section>
  );
}

function batchLoc(b: LookupBatch): string {
  return [b.rackNo && `Rack ${b.rackNo}`, b.shelfNo && `Shelf ${b.shelfNo}`, b.binNo && `Bin ${b.binNo}`].filter(Boolean).join(" · ");
}

/** Colour for a batch row by days-to-expiry (expired/≤7 red, ≤30 amber, else muted). */
function expiryTone(dte: number | null): string {
  if (dte == null) return "text-muted-foreground";
  if (dte < 0 || dte <= 7) return "text-red-600 dark:text-red-400";
  if (dte <= 30) return "text-amber-600";
  return "text-muted-foreground";
}

/** Section-shaped shimmer mirroring the lookup body (header card + 3 sections). */
function LookupSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3 rounded-xl border border-border bg-card p-4">
        <div className="space-y-2"><Shimmer className="h-5 w-48" /><Shimmer className="h-3 w-28" /></div>
        <div className="space-y-2"><Shimmer className="ml-auto h-6 w-16" /><Shimmer className="ml-auto h-3 w-20" /></div>
      </div>
      <Section title="On hand by godown">
        <table className="w-full text-sm"><tbody>
          <SkRows rows={2} cells={[{ w: "w-24" }, { w: "w-10", align: "right" }, { w: "w-10", align: "right" }, { w: "w-12", align: "right" }, { w: "w-8", align: "right" }]} />
        </tbody></table>
      </Section>
      <Section title="Batches">
        <div>{[0, 1].map((i) => (
          <div key={i} className="flex items-center gap-3 border-b border-border/60 px-4 py-2.5 last:border-0">
            <div className="min-w-0 flex-1 space-y-1.5"><Shimmer className="h-4 w-56 max-w-full" /><Shimmer className="h-3 w-28" /></div>
            <Shimmer className="h-4 w-16" /><Shimmer className="h-4 w-14" /><Shimmer className="h-4 w-8" />
          </div>
        ))}</div>
      </Section>
      <Section title="Recent movements">
        <div>{[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3 border-b border-border/60 px-4 py-2.5 last:border-0">
            <Shimmer className="h-5 w-[84px] shrink-0 rounded-full" />
            <Shimmer className="h-4 min-w-0 flex-1" />
            <Shimmer className="h-4 w-10" /><Shimmer className="h-4 w-20" />
          </div>
        ))}</div>
      </Section>
    </div>
  );
}

function LookupBody({ d }: Readonly<{ d: StockLookup }>) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-gradient-to-br from-muted/40 to-card p-4 shadow-sm">
        <div className="min-w-0">
          <div className="truncate text-base font-semibold text-foreground">{d.product.productName}</div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            {d.product.brand && <span className="font-medium">{d.product.brand}</span>}
            {d.product.segment && (
              <span className="rounded-full bg-background px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground ring-1 ring-inset ring-border">
                {d.product.segment}
              </span>
            )}
            {!d.product.brand && !d.product.segment && <span>—</span>}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="font-mono text-2xl font-bold leading-none tabular-nums text-foreground">{d.totals.qtyUnits.toLocaleString("en-IN")}</div>
          <div className="mt-1.5 text-[11px] uppercase tracking-wide text-muted-foreground">units · {litres(d.totals.litres)} L on hand</div>
        </div>
      </div>

      <Section title="On hand by godown" right={d.balances.length > 0 ? <CountChip n={d.balances.length} /> : undefined}>
        {d.balances.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">Not in stock at any godown.</p>
        ) : (
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border bg-muted/80 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground backdrop-blur-sm">
              <th className="px-4 py-2 text-left">Godown</th>
              <th className="px-3 py-2 text-right">Pack</th>
              <th className="px-3 py-2 text-right">Qty</th>
              <th className="px-3 py-2 text-right">Litres</th>
              <th className="px-3 py-2 text-right">Reorder</th>
            </tr></thead>
            <tbody>
              {d.balances.map((b, i) => (
                <tr key={`${b.locationName}-${b.packSizeLitres}-${i}`} className="border-b border-border/50 transition-colors last:border-0 hover:bg-muted/40">
                  <td className="px-4 py-2.5 font-medium text-foreground">{b.locationName}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">{packLabel(b.packSizeLitres, b.unit)}</td>
                  <td className="px-3 py-2.5 text-right">
                    <span className={`font-mono tabular-nums ${b.belowReorder ? "font-bold text-amber-700 dark:text-amber-400" : "text-foreground"}`}>{b.qtyUnits}</span>
                    {b.belowReorder && <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:ring-amber-800">LOW</span>}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-muted-foreground">{litres(b.litres)}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-muted-foreground">{b.reorderLevel ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section
        title="Batches"
        sub="location advisory"
        right={d.batches.length > 0 ? <CountChip n={d.batches.length} /> : undefined}
      >
        {d.batches.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">No batch / expiry / location recorded for this product.</p>
        ) : (
          <div className="max-h-56 overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-border bg-muted/80 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground backdrop-blur-sm">
                  <th className="px-4 py-2 text-left">Batch</th>
                  <th className="px-3 py-2 text-right">Landing / pack</th>
                  <th className="px-3 py-2 text-right">Expiry</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                </tr>
              </thead>
              <tbody>
                {d.batches.map((b) => {
                  const dte = b.daysToExpiry;
                  const tone = expiryTone(dte);
                  return (
                    <tr key={b.id} className="border-b border-border/50 align-top transition-colors last:border-0 hover:bg-muted/30">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs font-semibold text-foreground">{b.batchNumber ?? "—"}</span>
                          <span className="tabular-nums text-muted-foreground">{packLabel(b.packSizeLitres, b.unit)}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-muted-foreground">{b.locationName}{batchLoc(b) ? ` · ${batchLoc(b)}` : ""} · {b.source} · recd {b.receivedDate.slice(0, 10)}</div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        {b.rate != null
                          ? <span className="font-mono font-semibold tabular-nums text-foreground">{rupeesExact(b.rate)}</span>
                          : <span className="text-xs text-muted-foreground">Unpriced</span>}
                      </td>
                      <td className={`whitespace-nowrap px-3 py-2.5 text-right text-xs font-semibold ${tone}`}>
                        {b.expiryDate ? (
                          <>{formatMonthYear(b.expiryDate)}{dte != null && <span className="ml-1 font-mono font-normal">({dte < 0 ? `exp ${-dte}d` : `${dte}d`})</span>}</>
                        ) : "No expiry"}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{b.qtyUnits}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Recent movements" right={d.movements.length > 0 ? <CountChip n={d.movements.length} /> : undefined}>
        {d.movements.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">No movements yet.</p>
        ) : (
          <div className="max-h-56 overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-border bg-muted/80 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground backdrop-blur-sm">
                  <th className="px-4 py-2 text-left">Type</th>
                  <th className="px-3 py-2 text-left">Location</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                  <th className="px-3 py-2 text-right">When</th>
                </tr>
              </thead>
              <tbody>
                {d.movements.map((m) => {
                  const meta = KIND[m.kind];
                  return (
                    <tr key={m.id} className="border-b border-border/50 transition-colors last:border-0 hover:bg-muted/30">
                      <td className="px-4 py-2.5">
                        <span className={`inline-block w-[84px] rounded-full px-2 py-0.5 text-center text-[10px] font-bold ${meta.cls}`}>{meta.label}</span>
                      </td>
                      <td className="px-3 py-2.5 text-muted-foreground">
                        <span className="block max-w-[180px] truncate">{m.locationName}{m.note ? ` · ${m.note}` : ""}</span>
                      </td>
                      <td className={`px-3 py-2.5 text-right font-mono font-semibold tabular-nums ${m.qtyUnits < 0 ? "text-red-600 dark:text-red-400" : "text-green-700 dark:text-green-400"}`}>{m.qtyUnits > 0 ? "+" : ""}{m.qtyUnits}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right text-xs tabular-nums text-muted-foreground">{formatDateTime(m.movedAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}

export function StockLookupDialog({ actionConfig, onClose }: Readonly<{ actionConfig: ActionConfig; onClose: () => void }>) {
  const [productId, setProductId] = useState("");
  const skusQ = useQuery({ queryKey: ["stock-skus-all"], queryFn: () => fetchSkus(actionConfig, ""), staleTime: 60_000 });
  const products = useMemo<ProductOpt[]>(() => {
    const m = new Map<string, ProductOpt>();
    for (const s of skusQ.data ?? []) if (!m.has(s.productId)) m.set(s.productId, { productId: s.productId, productName: s.productName, brand: s.brand });
    return [...m.values()].sort((a, b) => a.productName.localeCompare(b.productName));
  }, [skusQ.data]);

  const lookupQ = useQuery({ queryKey: ["stock-lookup", productId], queryFn: () => fetchStockLookup(actionConfig, productId), enabled: Boolean(productId) });

  let panel: ReactNode = null;
  if (!productId) {
    panel = <p className="py-10 text-center text-sm text-muted-foreground">Pick a product to see its stock.</p>;
  } else if (lookupQ.isLoading) {
    panel = <LookupSkeleton />;
  } else if (lookupQ.error) {
    panel = <p className="text-sm font-medium text-destructive">{errorMessage(lookupQ.error, "Could not load the lookup.")}</p>;
  } else if (lookupQ.data) {
    panel = <LookupBody d={lookupQ.data} />;
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Stock lookup</DialogTitle>
          <DialogDescription>Check on-hand, batches and recent movements for any product.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <SearchSelect
            items={products} valueKey={productId} getKey={(p) => p.productId} getLabel={(p) => p.productName} onSelect={setProductId}
            placeholder={skusQ.isLoading ? "Loading products…" : "Search a product…"} searchPlaceholder="Search a product…" emptyText="No products found" contentClassName="w-[420px] p-0"
            renderOption={(p) => (
              <span className="flex min-w-0 flex-col">
                <span className="truncate">{p.productName}</span>
                {p.brand && <span className="truncate text-xs text-muted-foreground">{p.brand}</span>}
              </span>
            )}
          />

          {panel}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
