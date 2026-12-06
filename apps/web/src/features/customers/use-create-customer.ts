"use client";

import { type SyntheticEvent, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiRequest, errorMessage, type ActionConfig } from "@/lib/api-client";
import type { Customer } from "./customers-api";
import { parseCustomerForm, type CustomerFieldErrors, type CustomerFormMeta } from "./customer-create-payload";

/** The mandatory text inputs — Create stays disabled until each holds data
 *  (the three controlled fields, type/segment/SE, are gated separately). Format
 *  validity (10-digit phone, 6-digit pincode, …) is still enforced on submit. */
const REQUIRED_TEXT_FIELDS = [
  "legalName",
  "phone",
  "addressStreet",
  "addressCity",
  "addressState",
  "addressPincode",
  "creditLimit",
  "creditDays",
] as const;

/** State + submit for the Add-customer page: the SE dropdown query, the
 *  controlled type/segment/executive fields, and the validated POST. On a
 *  successful create it invalidates the list, resets, then hands the created
 *  customer to `onCreated` (the page redirects to the new customer's detail). */
export function useCreateCustomer(actionConfig: ActionConfig, onCreated: (customer: Customer) => void) {
  const queryClient = useQueryClient();
  const [customerType, setCustomerType] = useState("");
  const [segments, setSegments] = useState<string[]>([]);
  const [salesExecutiveId, setSalesExecutiveId] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  // Per-field inline validation messages (keyed by form field name), plus a
  // submit-level message for API / unexpected-response errors shown near the
  // footer. `submitted` flips true on the first Create so that, from then on,
  // every edit live-revalidates and clears messages as fields are fixed.
  const [errors, setErrors] = useState<CustomerFieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  // Whether every mandatory text input currently holds (non-blank) data — drives
  // the Create button's disabled state alongside the controlled fields. Updated
  // from the form's onInput; starts false (the form opens empty).
  const [requiredTextFilled, setRequiredTextFilled] = useState(false);
  // A per-form idempotency key: a double-submit / retry whose first attempt
  // actually committed replays to the same customer (200 + existing) instead of
  // inserting a duplicate or 409-ing on the phone. Stable for this form mount;
  // regenerated on reset() so a second customer entered after one succeeds gets
  // its own key.
  const [clientUuid, setClientUuid] = useState(() => crypto.randomUUID());

  const seQuery = useQuery({
    queryKey: ["sales-executives"],
    queryFn: () =>
      apiGet<{ salesExecutives: { id: string; name: string; isSuperAdmin?: boolean }[] }>(actionConfig, "/orders/sales-executives"),
  });
  // A customer's DEDICATED executive must be a real Sales Executive — the shared
  // endpoint also returns Super Admins (for order/collection credit), so exclude
  // them from the assignment picker (2026-11-25).
  const salesExecutives = (seQuery.data?.salesExecutives ?? []).filter((s) => !s.isSuperAdmin);
  const seError = seQuery.isError ? "Couldn't load sales executives. Refresh and try again." : null;

  function reset() {
    setCustomerType("");
    setSegments([]);
    setSalesExecutiveId("");
    setErrors({});
    setSubmitError(null);
    setSubmitted(false);
    setRequiredTextFilled(false);
    setClientUuid(crypto.randomUUID());
  }

  /** Recompute whether every mandatory TEXT input currently holds data, so the
   *  Create button can enable/disable as the user types. Reads the live form. */
  function syncRequiredTextFilled(form: HTMLFormElement | null) {
    if (!form) return;
    const fd = new FormData(form);
    setRequiredTextFilled(REQUIRED_TEXT_FIELDS.every((k) => String(fd.get(k) ?? "").trim().length > 0));
  }

  /** The form's onInput: keep the fill-state (for the button) and, once the user
   *  has tried to submit, the live error map both current. */
  function onFormInput(form: HTMLFormElement | null) {
    syncRequiredTextFilled(form);
    revalidate(form);
  }

  /** Re-run validation against the live form + controlled meta and refresh the
   *  per-field error map — clearing (and re-checking) the fields that currently
   *  show a message as the user fixes them. A no-op until the first Create (so
   *  the user isn't nagged while still typing) and again once the map is empty
   *  (nothing left to clear — any new problem resurfaces on the next Create),
   *  which also avoids re-parsing the whole form on every keystroke of a form
   *  that's already clean. The caller passes current meta overrides because a
   *  controlled setter's new value isn't in state yet when it fires this. */
  function revalidate(form: HTMLFormElement | null, meta?: Partial<CustomerFormMeta>) {
    if (!submitted || !form || Object.keys(errors).length === 0) return;
    const parsed = parseCustomerForm(new FormData(form), {
      customerType: meta?.customerType ?? customerType,
      segments: meta?.segments ?? segments,
      salesExecutiveId: meta?.salesExecutiveId ?? salesExecutiveId,
    });
    setErrors(parsed.ok ? {} : parsed.errors);
  }

  async function handleCreate(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isCreating) return; // guard a double-submit (Enter twice / double-click) before the button disables
    setSubmitted(true);
    const parsed = parseCustomerForm(new FormData(event.currentTarget), {
      customerType,
      segments,
      salesExecutiveId,
    });
    if (!parsed.ok) {
      setErrors(parsed.errors);
      setSubmitError(null);
      return;
    }
    setErrors({});
    setIsCreating(true);
    setSubmitError(null);
    try {
      const created = await apiRequest<Customer>(actionConfig, "POST", "/customers", {
        ...parsed.payload,
        clientUuid,
      });
      if (!created?.id) {
        // A 2xx without a usable record — don't navigate to /customers/undefined.
        setSubmitError("The customer was created but the server returned an unexpected response. Refresh the list.");
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
      reset();
      onCreated(created);
    } catch (e) {
      setSubmitError(errorMessage(e, "Failed to create customer."));
    } finally {
      setIsCreating(false);
    }
  }

  return {
    customerType, setCustomerType,
    segments, setSegments,
    salesExecutiveId, setSalesExecutiveId,
    isCreating, errors, submitError,
    requiredTextFilled,
    salesExecutives, seLoading: seQuery.isLoading, seError,
    reset, handleCreate, revalidate, onFormInput,
  };
}
