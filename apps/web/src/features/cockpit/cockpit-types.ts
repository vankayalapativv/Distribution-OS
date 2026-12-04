/** Shared cockpit row/detail shapes (list ↔ detail ↔ offboarding). */

export interface Ent {
  id: string;
  name: string;
  legalName: string;
  gstin: string;
  status: string;
  contactName?: string;
  contactEmail?: string;
  createdAt?: string;
  archivedAt?: string | null;
  purgedAt?: string | null;
  billingModel?: string | null;
  unitAmountPaisa?: number | null;
  flatAmountPaisa?: number | null;
}

export interface Detail extends Ent {
  addressLine1?: string;
  addressLine2?: string | null;
  addressCity?: string;
  addressState?: string;
  addressPincode?: string;
  contactPhone?: string;
  settings?: Array<{ key: string; value: string }>;
  godowns?: Array<{
    id?: string;
    name: string;
    addressLine?: string | null;
    city?: string | null;
    state: string;
    stateCode: string;
    pincode?: string | null;
    isDefault?: boolean;
  }>;
  duesBands?: Array<{ ordinal: number; fromDays: number; toDays: number | null; label: string }>;
  invoiceSeries?: { prefix: string; finYear: string; nextSeq: number } | null;
  billing?: {
    model: string | null;
    unitAmountPaisa: number | null;
    flatAmountPaisa: number | null;
    gstRateBp?: number;
    enforced?: boolean;
    freeForever?: boolean;
    freeUntil?: string | null;
  } | null;
}

export interface CockpitUser {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  status: string;
  createdAt?: string;
  roles: string[];
}

export const rupees = (p?: number | null): string => (p == null ? "—" : `₹${(p / 100).toLocaleString("en-IN")}`);

export function planLabel(e: Ent): string {
  if (e.billingModel === "per_seat") return `${rupees(e.unitAmountPaisa)} / user`;
  if (e.billingModel === "flat") return `${rupees(e.flatAmountPaisa)} flat`;
  return "—";
}

export function statusTone(s: string): string {
  if (s === "active") return "bg-[oklch(0.62_0.15_150/0.14)] text-[oklch(0.5_0.15_150)]";
  if (s === "rejected" || s === "purged") return "bg-destructive/10 text-destructive";
  if (s === "suspended" || s === "archived") return "bg-muted text-muted-foreground";
  return "bg-[oklch(0.57_0.13_60/0.16)] text-[oklch(0.5_0.13_60)]";
}
