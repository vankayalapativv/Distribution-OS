"use client";

import type { Customer } from "./customers-api";

/**
 * In-memory hand-off of the clicked customer from the list to the detail page.
 * The list already holds each row's full customer, so seeding this on row click
 * lets the detail header render instantly (no shimmer) while the fresh fetch
 * revalidates in the background. Survives client-side navigation; a direct URL
 * load / refresh misses it and falls back to the normal fetch + skeleton.
 */
const cache = new Map<string, Customer>();

export function cacheCustomer(customer: Customer): void {
  if (customer?.id) cache.set(customer.id, customer);
}

export function getCachedCustomer(id: string): Customer | undefined {
  return cache.get(id);
}

/**
 * Lightweight name-only hand-off for the many entry points that link to the
 * customer page but hold only `{ id, name }` (tasks, order/collection detail,
 * dashboard rows + dues, market-intelligence, map popups). Seeding this on
 * click lets the detail header show the real name immediately while the rest
 * (status, exec, code, Details cards) shimmers — a context-aware skeleton
 * instead of a blank one. The full-customer cache (list → detail) still wins.
 */
const nameHints = new Map<string, string>();

export function cacheCustomerHint(id: string | null | undefined, name: string | null | undefined): void {
  if (id && name) nameHints.set(id, name);
}

/** The best name we have for an id: the full cached customer's, else a hint. */
export function getCachedCustomerName(id: string): string | undefined {
  return cache.get(id)?.legalName ?? nameHints.get(id);
}
