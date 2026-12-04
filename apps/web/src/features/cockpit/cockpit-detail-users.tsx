"use client";

import { useEffect, useState } from "react";
import { StatusPill } from "./cockpit-bits";
import type { CockpitUser } from "./cockpit-types";

export function CockpitUsers({ enterpriseId }: { enterpriseId: string }) {
  const [users, setUsers] = useState<CockpitUser[] | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      const res = await fetch(`/api/platform/${enterpriseId}?users=1`, { cache: "no-store" });
      const b = (await res.json().catch(() => ({}))) as { data?: { users?: CockpitUser[] } };
      if (live) setUsers(b.data?.users ?? []);
    })();
    return () => {
      live = false;
    };
  }, [enterpriseId]);

  return (
    <div className="overflow-hidden rounded-[8px] border border-border">
      <table className="w-full border-collapse text-[13px]">
        <thead>
          <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
            <th className="px-3.5 py-2 font-semibold">Name</th>
            <th className="px-3.5 py-2 font-semibold">Contact</th>
            <th className="px-3.5 py-2 font-semibold">Roles</th>
            <th className="px-3.5 py-2 font-semibold">Status</th>
          </tr>
        </thead>
        <tbody>
          {users === null ? (
            Array.from({ length: 4 }).map((_, i) => (
              <tr key={i} className="border-b border-border last:border-0">
                <td className="px-3.5 py-2.5">
                  <div className="h-3.5 w-28 animate-pulse rounded bg-muted" />
                </td>
                <td className="px-3.5 py-2.5">
                  <div className="h-3 w-36 animate-pulse rounded bg-muted" />
                </td>
                <td className="px-3.5 py-2.5">
                  <div className="h-3 w-20 animate-pulse rounded bg-muted" />
                </td>
                <td className="px-3.5 py-2.5">
                  <div className="h-5 w-14 animate-pulse rounded-full bg-muted" />
                </td>
              </tr>
            ))
          ) : users.length === 0 ? (
            <tr>
              <td colSpan={4} className="px-3.5 py-6 text-center text-muted-foreground">
                No users.
              </td>
            </tr>
          ) : (
            users.map((u) => (
              <tr key={u.id} className="border-b border-border last:border-0">
                <td className="px-3.5 py-2.5 font-semibold">{u.name}</td>
                <td className="px-3.5 py-2.5 text-muted-foreground">
                  <div>{u.email}</div>
                  {u.phone ? <div className="text-[12px]">{u.phone}</div> : null}
                </td>
                <td className="px-3.5 py-2.5">
                  <div className="flex flex-wrap gap-1">
                    {u.roles.map((r) => (
                      <span key={r} className="rounded bg-secondary px-1.5 py-0.5 text-[10.5px] font-semibold text-muted-foreground">
                        {r}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="px-3.5 py-2.5">
                  <StatusPill s={u.status} />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
