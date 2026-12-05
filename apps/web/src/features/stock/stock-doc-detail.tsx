"use client";

import { type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Shimmer } from "@/components/ui/shimmer";
import { litres, rupees, formatDate } from "@/lib/format";
import { formatMonthYear } from "@/components/form/month-year-field";
import { errorMessage, type ActionConfig } from "@/lib/api-client";
import {
  fetchAdjustmentDetail, fetchGrnDetail, fetchGrnGroup, fetchOpeningDetail, fetchOpeningGroup, fetchTransferDetail,
  type AdjustmentDetail, type GrnDetail, type GrnGroupDetail, type OpeningDetail, type OpeningGroupDetail, type TransferDetail,
} from "./stock-api";
import { SkRows } from "./stock-skeletons";

export type DocKind = "grn" | "transfer" | "adjustment" | "opening" | "grn-group" | "opening-group";
/** A single document (by id), or a combined group (same supplier invoice / same opening date). */
export type DocRef =
  | { kind: "grn" | "transfer" | "adjustment" | "opening"; id: string }
  | { kind: "grn-group"; invoiceNo: string; locationId: string }
  | { kind: "opening-group"; date: string; locationId: string };

const REASON_LABEL: Record<string, string> = { damage: "Damage", count_correction: "Count correction", write_off: "Write-off", expiry: "Expiry", other: "Other" };
const TITLE: Record<DocKind, string> = { grn: "Stock-in", transfer: "Inter-godown transfer", adjustment: "Stock adjustment", opening: "Opening stock", "grn-group": "Stock-in (combined)", "opening-group": "Opening stock (combined)" };
/** Stable keys for the fixed-count meta shimmer blocks (avoids index keys). */
const DOC_META_KEYS = ["meta-a", "meta-b", "meta-c", "meta-d", "meta-e"];

function StatusPill({ status }: Readonly<{ status: string }>) {
  const ok = status === "posted";
  return <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${ok ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>{ok ? "Posted" : "Cancelled"}</span>;
}

function Meta({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className="space-y-0.5">
      <div className="text-[11px] tracking-wide text-muted-foreground">{label}</div>
      <div className="text-sm font-medium text-foreground">{children}</div>
    </div>
  );
}

function ProductCell({ name, pack, brand }: Readonly<{ name: string; pack: number; brand: string | null }>) {
  return (
    <td className="px-3 py-2 align-top">
      <div className="font-medium text-foreground">{name}</div>
      <div className="text-xs text-muted-foreground">{litres(pack)} L{brand ? ` · ${brand}` : ""}</div>
    </td>
  );
}

function LinesShell({ head, children, cols }: Readonly<{ head: ReactNode; children: ReactNode; cols?: readonly string[] }>) {
  return (
    <div className="overflow-hidden rounded-md border border-border">
      <div className="max-h-[52vh] overflow-y-auto">
        <table className="w-full text-sm">
          {cols ? <colgroup>{cols.map((c, i) => <col key={i} className={c} />)}</colgroup> : null}
          <thead className="sticky top-0 z-10"><tr className="border-b border-border bg-muted text-xs text-muted-foreground">{head}</tr></thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </div>
  );
}

/** Product + single-value tables (transfer / adjustment): value column hugs the product. */
const MOVE_COLS = ["w-[42%]", "w-[58%]"] as const;

/** A priced stock line — Stock-in / Opening / Transfer share this shape (rack/shelf/bin
 *  are optional: GRN & Opening carry them, Transfer does not). */
interface PricedLine {
  productName: string; packSizeLitres: number; brand: string | null;
  qtyUnits: number; rate: number | null; amount: number | null;
  batchNumber: string | null; expiryDate: string | null;
  rackNo?: string | null; shelfNo?: string | null; binNo?: string | null;
}
/** Column widths: Product wide, Qty hugging it (left), Rate/Amount right. */
const PRICED_COLS = ["w-[36%]", "w-[12%]", "w-[24%]", "w-[28%]"] as const;

function pricedSub(l: PricedLine): string {
  return [
    `${litres(l.packSizeLitres)} L`,
    l.brand,
    l.batchNumber && `Batch ${l.batchNumber}`,
    l.expiryDate && `Exp ${formatMonthYear(l.expiryDate)}`,
    [l.rackNo && `Rack ${l.rackNo}`, l.shelfNo && `Shelf ${l.shelfNo}`, l.binNo && `Bin ${l.binNo}`].filter(Boolean).join(" · "),
  ].filter(Boolean).join(" · ");
}

/** Shared lines table for priced docs — batch inline, capped-height scroll, sticky header.
 *  Row key carries the array index: two parcels of one batch at different rates are
 *  distinct lots (rate is part of lot identity), so product+pack+qty+batch is not unique. */
function PricedLinesTable({ lines, qtyLabel = "Qty" }: Readonly<{ lines: readonly PricedLine[]; qtyLabel?: string }>) {
  return (
    <LinesShell cols={PRICED_COLS} head={<>
      <th className="px-3 py-2 text-left font-medium">Product</th>
      <th className="px-3 py-2 text-left font-medium">{qtyLabel}</th>
      <th className="px-3 py-2 text-right font-medium">Rate ₹</th>
      <th className="px-3 py-2 text-right font-medium">Amount ₹</th>
    </>}>
      {lines.map((l, i) => (
        <tr key={`${l.productName}-${l.packSizeLitres}-${l.qtyUnits}-${l.batchNumber ?? ""}-${i}`} className="border-b border-border/60 last:border-0">
          <td className="px-3 py-2 align-top">
            <div className="font-medium text-foreground">{l.productName}</div>
            <div className="text-xs text-muted-foreground">{pricedSub(l)}</div>
          </td>
          <td className="px-3 py-2 text-left align-top font-mono">{l.qtyUnits}</td>
          <td className="px-3 py-2 text-right align-top font-mono">{l.rate ?? "—"}</td>
          <td className="px-3 py-2 text-right align-top font-mono">{l.amount == null ? "—" : rupees(l.amount)}</td>
        </tr>
      ))}
    </LinesShell>
  );
}

function GrnBody({ d }: Readonly<{ d: GrnDetail }>) {
  return (
    <>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Meta label="Supplier">{d.supplierName}</Meta>
        <Meta label="Godown">{d.locationName}</Meta>
        <Meta label="Status"><StatusPill status={d.status} /></Meta>
        <Meta label="Supplier invoice">{d.supplierInvoiceNo ?? "—"}</Meta>
        <Meta label="Stock-in value"><span className="font-mono">{rupees(d.totalValue)}</span></Meta>
        {d.note ? <Meta label="Note">{d.note}</Meta> : null}
      </div>
      <PricedLinesTable lines={d.lines} />
    </>
  );
}

function GrnGroupBody({ d }: Readonly<{ d: GrnGroupDetail }>) {
  return (
    <>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Meta label="Supplier">{d.supplierName}</Meta>
        <Meta label="Godown">{d.locationName}</Meta>
        <Meta label="Supplier invoice">{d.invoiceNo}</Meta>
        <Meta label="Combined value"><span className="font-mono">{rupees(d.totalValue)}</span></Meta>
        <Meta label={`Stock-ins (${d.grnNumbers.length})`}><span className="font-mono text-xs">{d.grnNumbers.join(", ")}</span></Meta>
      </div>
      <PricedLinesTable lines={d.lines} />
    </>
  );
}

function OpeningGroupBody({ d }: Readonly<{ d: OpeningGroupDetail }>) {
  return (
    <>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Meta label="Godown">{d.locationName}</Meta>
        <Meta label="Combined value"><span className="font-mono">{rupees(d.totalValue)}</span></Meta>
        <Meta label="Lines">{d.lineCount}</Meta>
      </div>
      <PricedLinesTable lines={d.lines} />
    </>
  );
}

function OpeningBody({ d }: Readonly<{ d: OpeningDetail }>) {
  return (
    <>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Meta label="Godown">{d.locationName}</Meta>
        <Meta label="Opening value"><span className="font-mono">{rupees(d.totalValue)}</span></Meta>
      </div>
      <PricedLinesTable lines={d.lines} />
    </>
  );
}

function TransferBody({ d }: Readonly<{ d: TransferDetail }>) {
  return (
    <>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Meta label="Route">{d.fromName} → {d.toName}</Meta>
        <Meta label="Status"><StatusPill status={d.status} /></Meta>
        <Meta label="Transfer value"><span className="font-mono">{rupees(d.totalValue)}</span></Meta>
        {d.note ? <Meta label="Note">{d.note}</Meta> : null}
      </div>
      <PricedLinesTable lines={d.lines} qtyLabel="Qty moved" />
    </>
  );
}

function AdjustmentBody({ d }: Readonly<{ d: AdjustmentDetail }>) {
  return (
    <>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Meta label="Godown">{d.locationName}</Meta>
        <Meta label="Reason">{REASON_LABEL[d.reason] ?? d.reason}</Meta>
        {d.note ? <Meta label="Note">{d.note}</Meta> : null}
      </div>
      <LinesShell cols={MOVE_COLS} head={<>
        <th className="px-3 py-2 text-left font-medium">Product</th>
        <th className="px-3 py-2 text-left font-medium">Change (+/−)</th>
      </>}>
        {d.lines.map((l, i) => (
          <tr key={`${l.productName}-${l.packSizeLitres}-${l.deltaUnits}-${i}`} className="border-b border-border/60 last:border-0">
            <ProductCell name={l.productName} pack={l.packSizeLitres} brand={l.brand} />
            <td className={`px-3 py-2 text-left align-top font-mono font-semibold ${l.deltaUnits < 0 ? "text-red-600" : "text-green-700"}`}>{l.deltaUnits > 0 ? "+" : ""}{l.deltaUnits}</td>
          </tr>
        ))}
      </LinesShell>
    </>
  );
}

/** Stable query-key parts for any DocRef (single id, or group params). */
function docKey(doc: DocRef): string[] {
  if (doc.kind === "grn-group") return [doc.kind, doc.locationId, doc.invoiceNo];
  if (doc.kind === "opening-group") return [doc.kind, doc.locationId, doc.date];
  return [doc.kind, doc.id];
}
/** The dialog title once data is loaded — invoice no for a GRN group, doc number otherwise. */
function docTitle(doc: DocRef, d: GrnDetail | TransferDetail | AdjustmentDetail | OpeningDetail | GrnGroupDetail | OpeningGroupDetail): string {
  if (doc.kind === "grn-group") return (d as GrnGroupDetail).invoiceNo;
  return (d as { docNumber: string }).docNumber;
}

export function StockDocDetailDialog({ actionConfig, doc, onClose }: Readonly<{
  actionConfig: ActionConfig; doc: DocRef; onClose: () => void;
}>) {
  const q = useQuery<GrnDetail | TransferDetail | AdjustmentDetail | OpeningDetail | GrnGroupDetail | OpeningGroupDetail>({
    queryKey: ["stock-doc", ...docKey(doc)],
    queryFn: async () => {
      if (doc.kind === "grn") return fetchGrnDetail(actionConfig, doc.id);
      if (doc.kind === "transfer") return fetchTransferDetail(actionConfig, doc.id);
      if (doc.kind === "opening") return fetchOpeningDetail(actionConfig, doc.id);
      if (doc.kind === "grn-group") return fetchGrnGroup(actionConfig, { locationId: doc.locationId, invoiceNo: doc.invoiceNo });
      if (doc.kind === "opening-group") return fetchOpeningGroup(actionConfig, { locationId: doc.locationId, date: doc.date });
      return fetchAdjustmentDetail(actionConfig, doc.id);
    },
  });

  const d = q.data;
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{d ? docTitle(doc, d) : TITLE[doc.kind]}</DialogTitle>
          <DialogDescription>{TITLE[doc.kind]}{d ? ` · ${formatDate(d.date)}` : ""}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {(() => {
            if (q.isLoading) {
              return (
                <>
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                    {DOC_META_KEYS.map((k) => (
                      <div key={k} className="space-y-1.5"><Shimmer className="h-3 w-16" /><Shimmer className="h-4 w-28" /></div>
                    ))}
                  </div>
                  <div className="overflow-hidden rounded-md border border-border">
                    <table className="w-full text-sm"><tbody>
                      <SkRows rows={3} cells={[{ w: "w-40", stack: "w-20" }, { w: "w-8", align: "right" }, { w: "w-10", align: "right" }, { w: "w-14", align: "right" }]} />
                    </tbody></table>
                  </div>
                </>
              );
            }
            if (q.error) {
              return <p className="text-sm font-medium text-destructive">{errorMessage(q.error, "Could not load this document.")}</p>;
            }
            if (doc.kind === "grn") return <GrnBody d={d as GrnDetail} />;
            if (doc.kind === "transfer") return <TransferBody d={d as TransferDetail} />;
            if (doc.kind === "opening") return <OpeningBody d={d as OpeningDetail} />;
            if (doc.kind === "grn-group") return <GrnGroupBody d={d as GrnGroupDetail} />;
            if (doc.kind === "opening-group") return <OpeningGroupBody d={d as OpeningGroupDetail} />;
            return <AdjustmentBody d={d as AdjustmentDetail} />;
          })()}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
