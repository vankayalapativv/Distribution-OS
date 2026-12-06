import { Fragment } from "react";
import Link from "next/link";
import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import type { Crumb } from "./dashboard-nav";

/**
 * Title-case a breadcrumb label for display: capitalizes each ALL-lowercase word
 * but leaves any word that already contains an uppercase letter completely
 * untouched. So English phrases get cased ("ordered, not yet invoiced" →
 * "Ordered, Not Yet Invoiced", "oils — by SKU (billed)" → "Oils — By SKU
 * (Billed)") while acronyms (GST, SKU, HSN), codes (ORD-00123) and
 * intentionally-cased proper nouns in a detail crumb (a customer "eBiz", a brand
 * "iQor") are preserved verbatim — a dynamic entity crumb never corrupts a real
 * name. Idempotent.
 */
function titleCase(label: string): string {
  return label.replace(/\p{L}[\p{L}']*/gu, (word) =>
    /\p{Lu}/u.test(word) ? word : word.charAt(0).toUpperCase() + word.slice(1),
  );
}

/**
 * The centralized breadcrumb trail, rendered by <DashboardShell> at the top of
 * every content page (above the title). Built on the shadcn breadcrumb. The LAST
 * crumb is the current page (non-link); a crumb with an `href` is a link, a crumb
 * without one is a plain label (the role section name). Every label is shown in
 * Title Case (see `titleCase`).
 *
 * On phones the MIDDLE crumbs collapse to a single ellipsis — so a 3-step trail
 * reads `Section · … · Current` under `sm`, and `Section · Item · Current` at
 * `sm`+. A 2-step trail (list page) has no middle, so nothing collapses.
 */
export function Breadcrumbs({ crumbs }: Readonly<{ crumbs: readonly Crumb[] }>) {
  if (crumbs.length === 0) return null;
  const last = crumbs.length - 1;
  const hasMiddle = crumbs.length > 2;

  return (
    <Breadcrumb>
      <BreadcrumbList>
        {crumbs.map((c, i) => {
          const isLast = i === last;
          const isMiddle = i !== 0 && !isLast;
          // Dynamic entity crumbs (`raw`) render verbatim so they read exactly as
          // the page heading; structural crumbs are Title-Cased.
          const label = c.raw ? c.label : titleCase(c.label);
          return (
            <Fragment key={`${i}-${c.label}`}>
              {/* Mobile-only ellipsis stands in for the hidden middle crumbs. */}
              {isLast && hasMiddle && (
                <Fragment>
                  <BreadcrumbItem className="sm:hidden">
                    <BreadcrumbEllipsis />
                  </BreadcrumbItem>
                  <BreadcrumbSeparator className="sm:hidden" />
                </Fragment>
              )}
              <BreadcrumbItem className={isMiddle ? "hidden sm:inline-flex" : undefined}>
                {isLast ? (
                  <BreadcrumbPage>{label}</BreadcrumbPage>
                ) : c.href ? (
                  <BreadcrumbLink render={<Link href={c.href} />}>{label}</BreadcrumbLink>
                ) : (
                  <span>{label}</span>
                )}
              </BreadcrumbItem>
              {!isLast && (
                <BreadcrumbSeparator className={isMiddle ? "hidden sm:inline-flex" : undefined} />
              )}
            </Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
