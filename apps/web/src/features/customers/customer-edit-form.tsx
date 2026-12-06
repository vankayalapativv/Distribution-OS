"use client";

import { type SyntheticEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DialogBody, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiRequest, errorMessage, type ActionConfig } from "@/lib/api-client";
import { splitSegments } from "./customer-edit-fields";
import { CustomerEditFormFields } from "./customer-edit-form-fields";
import { buildEditPayload, validateEditPayload, type CustomerEditErrors } from "./customer-edit-payload";
import type { Customer } from "./customers-api";

export function EditForm({
  customer,
  actionConfig,
  onDone,
  onCancel,
}: {
  readonly customer: Customer;
  readonly actionConfig: ActionConfig;
  readonly onDone: (customer: Customer) => void;
  readonly onCancel: () => void;
}) {
  const [customerType, setCustomerType] = useState(customer.customerType);
  const [segments, setSegments] = useState<string[]>(splitSegments(customer.segment));
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Per-field inline messages (same rules as create + the API). `submitted` flips
  // true on the first Save so that, from then on, each edit live-clears the fixed
  // fields — a no-op before the first Save, so the user isn't nagged while typing.
  const [errors, setErrors] = useState<CustomerEditErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  function revalidate(form: HTMLFormElement | null) {
    if (!submitted || !form || Object.keys(errors).length === 0) return;
    setErrors(validateEditPayload(buildEditPayload(new FormData(form), { customerType, segments }), customer));
  }

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;
    setSubmitted(true);
    const fd = new FormData(event.currentTarget);
    const body = buildEditPayload(fd, { customerType, segments });
    const fieldErrors = validateEditPayload(body, customer);
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      setError(null);
      return;
    }
    setErrors({});
    setIsSaving(true);
    setError(null);
    try {
      const updated = await apiRequest<Customer>(actionConfig, "PATCH", `/customers/${customer.id}`, body);
      onDone(updated);
    } catch (e) {
      setError(errorMessage(e, "Failed to update customer."));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={handleSubmit}
      onInput={(e) => revalidate(e.currentTarget)}
      className="flex min-h-0 flex-1 flex-col"
    >
      <DialogHeader>
        <DialogTitle>Edit customer</DialogTitle>
      </DialogHeader>
      <DialogBody className="space-y-6">
        <CustomerEditFormFields
          customer={customer}
          customerType={customerType}
          setCustomerType={setCustomerType}
          segments={segments}
          setSegments={setSegments}
          errors={errors}
        />
        {error && (
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
        )}
      </DialogBody>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSaving}>
          {isSaving ? "Saving…" : "Save changes"}
        </Button>
      </DialogFooter>
    </form>
  );
}
