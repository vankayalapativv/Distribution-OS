import { Label } from "@/components/ui/label";
import { SearchSelect } from "@/features/orders/search-select";
import { DialogSection } from "@/components/ui/dialog";
import { TextField } from "@/components/form/text-field";
import { PhoneField } from "@/components/form/phone-field";
import { CodeField } from "@/components/form/code-field";
import {
  CustomerSegmentPicker,
  CUSTOMER_TYPE_OPTIONS,
  onTypeChange,
} from "./customer-segment-picker";
import type { CustomerFieldErrors } from "./customer-create-payload";

// Re-exported so existing `./customers-form-fields` imports keep resolving.
export { CUSTOMER_SEGMENTS } from "./customer-segment-picker";

/** Add-Customer fields grouped into labeled <DialogSection>s; render inside a
 *  <DialogBody className="space-y-6">. Type + segments are dialog-controlled.
 *  `errors` carries per-field inline messages (keyed by field name); each field
 *  turns its border + ring red (via aria-invalid) and shows the message below. */
export function CustomerFormFields({
  customerType,
  setCustomerType,
  segments,
  setSegments,
  errors,
}: {
  readonly customerType: string;
  readonly setCustomerType: (v: string) => void;
  readonly segments: string[];
  readonly setSegments: (fn: (cur: string[]) => string[]) => void;
  readonly errors: CustomerFieldErrors;
}) {
  return (
    <>
      <DialogSection label="Identity">
        <div className="grid grid-cols-2 gap-4">
          <TextField label="Legal Name" name="legalName" required error={errors.legalName} />
          <TextField label="Trade Name" name="tradeName" error={errors.tradeName} />
          <TextField label="Customer Name (Contact Person)" name="customerName" error={errors.customerName} />
        </div>
      </DialogSection>

      <DialogSection label="Contact">
        <div className="grid grid-cols-2 gap-4">
          <PhoneField label="Phone Number" name="phone" placeholder="" required error={errors.phone} />
          <PhoneField label="Alternative Phone" name="alternativePhone" placeholder="" error={errors.alternativePhone} />
        </div>
      </DialogSection>

      <DialogSection label="Classification">
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <Label>Customer Type <span className="text-destructive">*</span></Label>
            <SearchSelect
              items={CUSTOMER_TYPE_OPTIONS}
              valueKey={customerType}
              getKey={(o) => o.value}
              getLabel={(o) => o.label}
              onSelect={onTypeChange(setCustomerType)}
              placeholder="Select type"
              searchPlaceholder="Search type…"
              emptyText="No type found"
              triggerClassName={errors.customerType ? "border-destructive ring-3 ring-destructive/20" : undefined}
              contentClassName="w-(--anchor-width) p-0"
            />
            {errors.customerType && <p className="text-sm text-destructive">{errors.customerType}</p>}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Segment <span className="text-destructive">*</span> (pick all that apply)</Label>
            <div
              className={
                errors.segments ? "rounded-lg border border-destructive ring-3 ring-destructive/20 p-2 -m-2" : undefined
              }
            >
              <CustomerSegmentPicker segments={segments} setSegments={setSegments} />
            </div>
            {errors.segments && <p className="text-sm text-destructive">{errors.segments}</p>}
          </div>
        </div>
      </DialogSection>

      <DialogSection label="Tax IDs">
        <div className="grid grid-cols-2 gap-4">
          <CodeField label="GST Number" name="gstNumber" length={15} error={errors.gstNumber} />
          <CodeField label="PAN Number" name="panNumber" length={10} error={errors.panNumber} />
          <CodeField containerClassName="col-span-2" label="Udyam Aadhar Number" name="aadharNumber" length={19} allowDash error={errors.aadharNumber} />
        </div>
      </DialogSection>

      <DialogSection label="Address">
        <div className="grid grid-cols-2 gap-4">
          <TextField containerClassName="col-span-2" label="Street / Area" name="addressStreet" required error={errors.addressStreet} />
          <TextField label="City" name="addressCity" required error={errors.addressCity} />
          <TextField label="State" name="addressState" required error={errors.addressState} />
          <TextField label="Pincode" name="addressPincode" required error={errors.addressPincode} />
        </div>
      </DialogSection>

      <DialogSection label="Credit">
        <div className="grid grid-cols-2 gap-4">
          <TextField label="Credit Limit (₹)" name="creditLimit" type="number" min="0" required error={errors.creditLimit} />
          <TextField label="Credit Days" name="creditDays" type="number" min="0" required error={errors.creditDays} />
          <TextField containerClassName="col-span-2" label="Email" name="email" type="email" error={errors.email} />
        </div>
      </DialogSection>
    </>
  );
}
