"use client";

import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { apiRequest, errorMessage, type ActionConfig } from "@/lib/api-client";

/**
 * ⋮ header menu for a customer. Holds the edit actions (Edit, Change Status) for
 * roles that may edit, plus "Copy ledger link" — which mints (once) the
 * customer's permanent public-statement token and copies `${origin}/statement/<token>`
 * to the clipboard. Shown for all three back-office roles. The link is public and
 * un-revocable by design.
 */
function copyStatusLabel(busy: boolean, copied: boolean): string {
  if (busy) return "…";
  if (copied) return "Copied ✓";
  return "";
}

/**
 * Copy text to the clipboard. Tries the async Clipboard API first, then falls
 * back to a hidden-textarea `execCommand('copy')` for webviews / insecure
 * contexts where the async API is blocked (the desktop app shell is one). Returns
 * whether the copy succeeded.
 */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Async API blocked — fall through to the legacy selection copy.
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function CustomerStatementLinkMenu({
  customerId,
  actionConfig,
  canEdit = false,
  onEdit,
  onStatus,
}: {
  readonly customerId: string;
  readonly actionConfig: ActionConfig;
  readonly canEdit?: boolean;
  readonly onEdit?: () => void;
  readonly onStatus?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function copyLink() {
    setBusy(true);
    setError(null);
    try {
      const { token } = await apiRequest<{ token: string }>(
        actionConfig,
        "POST",
        `/customers/${customerId}/statement-token`,
      );
      const link = `${window.location.origin}/statement/${token}`;
      if (await copyText(link)) {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      } else {
        setError("Couldn't copy the link. Please try again.");
      }
    } catch (e) {
      setError(errorMessage(e, "Couldn't generate the link. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label="More actions"
        className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border bg-background text-lg leading-none text-muted-foreground hover:bg-accent hover:text-foreground"
      >
        ⋮
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 gap-0 p-0">
        {canEdit ? (
          <div className="border-b border-border p-2.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onEdit?.();
              }}
              className="flex w-full items-center rounded-md px-2.5 py-2 text-[13px] font-medium text-foreground hover:bg-accent"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onStatus?.();
              }}
              className="flex w-full items-center rounded-md px-2.5 py-2 text-[13px] font-medium text-foreground hover:bg-accent"
            >
              Change Status
            </button>
          </div>
        ) : null}

        <div className="p-2.5">
          <button
            type="button"
            onClick={copyLink}
            disabled={busy}
            className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-[13px] font-medium text-foreground hover:bg-accent disabled:opacity-60"
          >
            <span>Copy ledger link</span>
            <span className="text-[12px] text-muted-foreground">
              {copyStatusLabel(busy, copied)}
            </span>
          </button>

          {error ? <p className="mt-2 px-1 text-[12px] text-red-600">{error}</p> : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
