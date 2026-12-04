-- Enterprise offboarding (Owner cockpit): soft-archive → permanent purge.
--
-- Two new terminal-ish states on `enterprises.status`:
--   * 'archived' — the company is offboarded but NOT yet wiped. Reversible
--     (Restore → 'active'). Its users are blocked from signing in (treated like
--     'suspended' by the auth/onboarding gate) and it drops out of the cockpit's
--     active lists into the Archived view.
--   * 'purged'  — the company's operational data, login accounts and uploaded
--     files have been permanently destroyed. The enterprises row survives as a
--     TOMBSTONE (name + billing/charge history retained for accounting), so it
--     still appears in the Archived view. A purged enterprise has no users, so
--     the login gate never sees it.
--
-- `archived_at` / `purged_at` timestamp each transition (IST-agnostic UTC) for
-- the Archived view ordering and audit. Both additive + nullable, so existing
-- rows are unaffected. Idempotent (drop-if-exists + add-if-not-exists) so a
-- re-run is safe.

alter table enterprises drop constraint if exists enterprises_status_check;
alter table enterprises add constraint enterprises_status_check
  check (status in ('pending','active','rejected','suspended','archived','purged'));

alter table enterprises
  add column if not exists archived_at timestamptz,
  add column if not exists purged_at  timestamptz;
