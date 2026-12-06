"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { DashboardRole } from "./dashboard-nav";

/**
 * The signed-in viewer's web role, provided by the server (root layout) so client
 * islands — notably a route `loading.tsx` fallback, which cannot fetch — can render
 * the role-correct dashboard chrome (the sidebar is role-aware) with NO flash of a
 * wrong-role nav. Null when not signed in / not a web role; dashboard pages are
 * guarded by the layout, so inside the (dashboard) group this is always a web role.
 */
const RoleContext = createContext<DashboardRole | null>(null);

export function RoleProvider({
  value,
  children,
}: {
  readonly value: DashboardRole | null;
  readonly children: ReactNode;
}) {
  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>;
}

export function useViewerRole(): DashboardRole | null {
  return useContext(RoleContext);
}
