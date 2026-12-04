"use client";

import { useState } from "react";
import { Section, Info } from "./cockpit-bits";
import { CockpitEditPanel } from "./cockpit-edit-panel";
import type { Detail } from "./cockpit-types";

const setting = (d: Detail, k: string) => d.settings?.find((s) => s.key === k)?.value ?? "—";

export function CockpitOverview({
  detail,
  busy,
  onSave,
}: {
  detail: Detail;
  busy: boolean;
  onSave: (payload: Record<string, unknown>) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const canEdit = detail.status !== "rejected" && detail.status !== "purged";

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-primary">Company profile</div>
        {canEdit ? (
          <button className="text-[12px] font-semibold text-primary hover:underline" onClick={() => setEditing((v) => !v)}>
            {editing ? "Cancel" : "Edit details"}
          </button>
        ) : null}
      </div>

      {editing ? (
        <CockpitEditPanel
          profile={{
            name: detail.name,
            legalName: detail.legalName,
            gstin: detail.gstin,
            contactName: detail.contactName,
            contactPhone: detail.contactPhone,
            contactEmail: detail.contactEmail,
            addressLine1: detail.addressLine1,
            addressLine2: detail.addressLine2,
            addressCity: detail.addressCity,
            addressState: detail.addressState,
            addressPincode: detail.addressPincode,
          }}
          settings={Object.fromEntries((detail.settings ?? []).map((s) => [s.key, s.value]))}
          invoice={{
            prefix: detail.invoiceSeries?.prefix ?? "",
            finYear: detail.invoiceSeries?.finYear ?? "",
            nextSeq: detail.invoiceSeries?.nextSeq ?? null,
          }}
          godowns={(detail.godowns ?? []).map((g) => ({
            id: g.id,
            name: g.name,
            addressLine: g.addressLine,
            city: g.city,
            state: g.state,
            stateCode: g.stateCode,
            pincode: g.pincode,
            isDefault: g.isDefault,
          }))}
          duesBands={(detail.duesBands ?? []).map((b) => ({
            ordinal: b.ordinal,
            fromDays: b.fromDays,
            toDays: b.toDays,
            label: b.label,
          }))}
          busy={busy}
          onSave={onSave}
        />
      ) : (
        <ReadOnlySections detail={detail} />
      )}
    </div>
  );
}

function ReadOnlySections({ detail }: { detail: Detail }) {
  return (
    <div className="flex flex-col gap-5">
      <Section title="Administrator">
        <Info label="Name" value={detail.contactName} />
        <Info label="Designation" value={setting(detail, "admin_designation")} />
      </Section>
      <Section title="Company">
        <Info label="Trade name" value={detail.name} />
        <Info label="Legal name" value={detail.legalName} />
        <Info label="GSTIN" value={detail.gstin} mono />
        <Info label="Business phone" value={detail.contactPhone} />
        <Info label="Business email" value={detail.contactEmail} />
      </Section>
      <Section title="Registered address">
        <Info label="Line 1" value={detail.addressLine1} />
        {detail.addressLine2 ? <Info label="Line 2" value={detail.addressLine2} /> : null}
        <Info label="City" value={detail.addressCity} />
        <Info label="State" value={detail.addressState} />
        <Info label="Pincode" value={detail.addressPincode} mono />
      </Section>
      <Section title="Banking &amp; payment">
        <Info label="Bank" value={setting(detail, "company_bank_name")} />
        <Info label="Account holder" value={setting(detail, "company_bank_account_name")} />
        <Info label="Account number" value={setting(detail, "company_bank_account_number")} mono />
        <Info label="IFSC" value={setting(detail, "company_bank_ifsc")} mono />
        <Info label="UPI ID" value={setting(detail, "company_upi_id")} mono />
      </Section>
      <Section title="Godowns">
        {(detail.godowns ?? []).map((g, i) => (
          <Info
            key={i}
            label={`Godown ${i + 1}`}
            value={`${g.name}${g.city ? ` · ${g.city}` : ""} · ${g.state ?? ""} (${g.stateCode ?? "—"})`}
          />
        ))}
      </Section>
      <Section title="Collection dues bands">
        {(detail.duesBands ?? []).map((b) => (
          <Info key={b.ordinal} label={b.label} value={`${b.fromDays} – ${b.toDays == null ? "∞" : b.toDays} days`} />
        ))}
      </Section>
    </div>
  );
}
