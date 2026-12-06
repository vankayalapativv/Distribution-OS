"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { withQueryClient } from "@/components/data-table/query-provider";
import { DashboardShell } from "@/features/shell/dashboard-shell";
import { type ActionConfig } from "@/lib/api-client";
import { SearchSelect } from "@/features/orders/search-select";
import { CustomerFormFields } from "./customers-form-fields";
import { useCreateCustomer } from "./use-create-customer";
import { cacheCustomer } from "./customers-cache";
import { type CustomersRole } from "./customers-list-logic";

/**
 * The dedicated "Add customer" page (replaces the old modal). Renders inside
 * <DashboardShell> under the Customers nav with the form in a single card on the
 * slate background. On success it seeds the detail-header cache and redirects to
 * the new customer's detail page. Cancel returns to the list.
 */
function CustomerCreateInner({
  role,
  actionConfig,
}: {
  readonly role: CustomersRole;
  readonly actionConfig: ActionConfig;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const f = useCreateCustomer(actionConfig, (created) => {
    cacheCustomer(created); // seed the detail header so it renders instantly
    router.push(`/customers/${created.id}`);
  });
  // Controlled fields (type / segments / SE) don't emit form `input` events, so
  // after the first submit we re-validate explicitly on each pick, passing the
  // new value (it isn't in state yet) so its message clears the instant it's fixed.
  const pickType = (v: string) => {
    f.setCustomerType(v);
    f.revalidate(formRef.current, { customerType: v });
  };
  const pickSegments = (updater: (cur: string[]) => string[]) => {
    const next = updater(f.segments);
    f.setSegments(next);
    f.revalidate(formRef.current, { segments: next });
  };
  const pickSalesExecutive = (v: string) => {
    f.setSalesExecutiveId(v);
    f.revalidate(formRef.current, { salesExecutiveId: v });
  };
  const seMessage = f.seError ?? f.errors.salesExecutiveId;

  return (
    <DashboardShell role={role} active="customers" crumb="Add customer">
      <form
        ref={formRef}
        noValidate
        onSubmit={f.handleCreate}
        onInput={(e) => f.onFormInput(e.currentTarget)}
        className="mx-auto w-full max-w-5xl"
      >
        <div className="rounded-xl border border-border bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-1">
            <h1 className="text-lg font-semibold text-foreground">Add customer</h1>
            <p className="text-sm text-muted-foreground">A retailer or workshop account.</p>
          </div>

          <div className="mt-6 space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <Label>
                  Sales Executive <span className="text-destructive">*</span>
                </Label>
                <SearchSelect
                  items={f.salesExecutives}
                  valueKey={f.salesExecutiveId}
                  getKey={(u) => u.id}
                  getLabel={(u) => u.name}
                  onSelect={pickSalesExecutive}
                  placeholder="Assign to a sales executive"
                  searchPlaceholder="Search executives…"
                  emptyText={f.seLoading ? "Loading…" : "No executives found"}
                  triggerClassName={seMessage ? "border-destructive ring-3 ring-destructive/20" : undefined}
                  contentClassName="w-(--anchor-width) p-0"
                />
                {seMessage && <p className="text-sm text-destructive">{seMessage}</p>}
              </div>
            </div>
            <CustomerFormFields
              customerType={f.customerType}
              setCustomerType={pickType}
              segments={f.segments}
              setSegments={pickSegments}
              errors={f.errors}
            />
            {f.submitError && (
              <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{f.submitError}</p>
            )}
          </div>

          <div className="mt-8 flex justify-end gap-3 border-t border-border pt-6">
            <Button type="button" variant="outline" onClick={() => router.push("/customers")}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                f.isCreating ||
                !f.requiredTextFilled ||
                f.segments.length === 0 ||
                !f.customerType ||
                !f.salesExecutiveId
              }
            >
              {f.isCreating ? "Creating…" : "Create customer"}
            </Button>
          </div>
        </div>
      </form>
    </DashboardShell>
  );
}

export const CustomerCreateView = withQueryClient(CustomerCreateInner);
