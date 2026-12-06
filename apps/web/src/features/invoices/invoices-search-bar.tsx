"use client";

import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { InvoicesListState } from "./use-invoices-list";

/** Live search box (debounced in the hook) + a Clear and a customer-filter chip. */
export function InvoicesSearchBar({ s }: { readonly s: InvoicesListState }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        className="h-9 w-[320px] max-w-full bg-white"
        placeholder="Search invoice no, customer, phone…"
        value={s.qInput}
        onChange={(e) => s.setQInput(e.target.value)}
      />
      {s.applied ? (
        <Button type="button" variant="ghost" onClick={s.clearSearch}>Clear</Button>
      ) : null}
      {s.customerId ? (
        <button
          type="button"
          onClick={s.clearCustomer}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-accent px-3 text-sm text-foreground hover:bg-accent/70"
        >
          Customer: <span className="font-medium">{s.customerName ?? "selected"}</span>
          <X className="size-3.5 text-muted-foreground" />
        </button>
      ) : null}
    </div>
  );
}
