// Single source of the tracking auto-close cutoff rule, shared by the attendance
// readers (`attendance.ts`), the auto-close cron (`tracking-maintenance.ts`), and
// the Start-Day stale-session self-heal (`tracking-sessions.ts`). "When does a
// tracking day end" is defined here exactly once; the three callers embed these
// snippets via `sql.unsafe` (they are constant strings built only from the
// integer cutoff hours — no caller input — so there is no injection surface).

// Hard-coded tracking auto-close hours (IST), identical for every enterprise.
// Sales Executives are tracked until 8 PM (20:00) of their IST day; Logistics
// until the END of the IST day (hour 24 → the next-day midnight, i.e. the run
// auto-closes at the date rollover). See `trackingCutoffHour` /
// `isAfterAllowedEndTime` in tracking-sessions.ts for the point-drop semantics.
export const SE_TRACKING_STOP_HOUR = 20;
export const LOGISTICS_TRACKING_STOP_HOUR = 24;

// ⚠️ Both builders splice their string arguments directly into SQL that the
// callers run via `sql.unsafe`. The arguments are therefore TRUSTED SQL
// fragments — column references or constant expressions written in code
// (e.g. "r.code", "g.session_date", "coalesce(uc.hour, 24)") — and must NEVER be
// request-derived data, or that would be SQL injection. All current call sites
// pass hard-coded literals; keep it that way.

/** SQL snippet: the tracking cutoff HOUR for a single role-code column, with the
 *  Sales-Executive cutoff winning over Logistics. Aggregate it with `min(...)`
 *  over a user's `('SALES_EXECUTIVE','LOGISTICS')` roles at the call site (min so
 *  a user holding both roles gets the earlier SE cutoff). `roleCol` is trusted
 *  SQL (a column reference), never caller input — see the warning above. */
export function cutoffHourCaseSql(roleCol: string): string {
  return `case when ${roleCol} = 'SALES_EXECUTIVE' then ${SE_TRACKING_STOP_HOUR} else ${LOGISTICS_TRACKING_STOP_HOUR} end`;
}

/** SQL snippet: the IST cutoff INSTANT of a session — its `dateCol` at `hourExpr`
 *  o'clock, interpreted in the session's own timezone (`tzCol`, default
 *  Asia/Kolkata). Hour 24 rolls to the next day's midnight. All three args are raw
 *  SQL column/expression refs, e.g. `"g.session_date"`, `"g.timezone"`,
 *  `"coalesce(uc.hour, 24)"`. All three are trusted SQL (code-defined column
 *  refs / constant expressions), never caller input — see the warning above. */
export function cutoffInstantSql(dateCol: string, tzCol: string, hourExpr: string): string {
  return `((${dateCol}::text || ' ' || lpad((${hourExpr})::text, 2, '0') || ':00')::timestamp at time zone coalesce(${tzCol}, 'Asia/Kolkata'))`;
}
