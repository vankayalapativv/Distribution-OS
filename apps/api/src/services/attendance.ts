import type { SqlClient } from "../lib/db";
import { ApiError } from "../lib/errors";
import { cutoffHourCaseSql, cutoffInstantSql, LOGISTICS_TRACKING_STOP_HOUR } from "./tracking-cutoff-sql";

// SE attendance = the "Start day" GPS tracking session. The earliest
// started_at on a session_date is when the SE began their day (a user can
// occasionally open more than one session in a day). Read-only; IST throughout.

/**
 * The per-session derivation shared by all three readers (daily / monthly /
 * grid): one row per tracking session, carrying its raw fields plus `eff_end` —
 * the effective end instant = the manual `ended_at` if present, else the role's
 * auto-close cutoff for its IST day once that instant has passed (so a forgotten
 * day still shows worked time even though the auto-close cron is independent),
 * guarded to null when it would precede `started_at` (a session begun after its
 * cutoff). The cutoff hour is resolved ONCE per user via the `uc` aggregate
 * (SE 20 / Logistics 24; min() so a dual-role user gets the SE cutoff), not once
 * per session row. Each reader appends its own `where` + grouping.
 *
 * Embedded as raw SQL via `sql.unsafe` so the three readers share one source
 * (the neon tagged template can't nest a plain string otherwise). This string is
 * a compile-time constant built only from our own integer cutoff constants
 * (via the `tracking-cutoff-sql` builders) — no caller input is interpolated —
 * so there is no injection surface. Exported for the DB-integration test
 * (`attendance-db.test.ts`), which runs it against a real Postgres.
 */
export const SESSION_ROWS_SQL = `
  select
    g.user_id, g.session_date, g.started_at, g.ended_at, g.ended_reason,
    g.start_odometer, g.end_odometer, g.total_distance_km,
    case when ee.val >= g.started_at then ee.val end as eff_end
  from gps_tracking_sessions g
  left join (
    select ur2.user_id, min(${cutoffHourCaseSql("r2.code")}) as hour
    from user_roles ur2 join roles r2 on r2.id = ur2.role_id
    where r2.code in ('SALES_EXECUTIVE', 'LOGISTICS')
    group by ur2.user_id
  ) uc on uc.user_id = g.user_id
  cross join lateral (
    select ${cutoffInstantSql("g.session_date", "g.timezone", `coalesce(uc.hour, ${LOGISTICS_TRACKING_STOP_HOUR})`)} as cutoff_ts
  ) cut
  cross join lateral (
    select coalesce(g.ended_at, case when cut.cutoff_ts <= now() then cut.cutoff_ts end) as val
  ) ee
`;

/**
 * The shared per-day aggregate projection over the `s` rows produced by
 * `SESSION_ROWS_SQL` — the same six figures in all three readers. Each reader
 * supplies its own leading group key(s) and `group by`. Embedded via `sql.unsafe`
 * (a constant string, no caller input).
 */
export const SESSION_AGG_SQL = `
  min(s.started_at) as "startTime",
  max(s.eff_end) as "endTime",
  max(s.ended_at) filter (where s.ended_reason = 'manual') as "manualEndTime",
  (array_agg(s.start_odometer order by s.started_at) filter (where s.start_odometer is not null))[1] as "startOdometer",
  max(s.end_odometer) filter (where s.ended_reason = 'manual') as "endOdometer",
  sum(s.total_distance_km) as "trackedDistanceKm"
`;

/** The half-open [start, next) YYYY-MM-DD bounds of a YYYY-MM month, so a date
 *  column can be filtered with a sargable `>= start and < next` range (which can
 *  use an index) instead of the non-sargable `to_char(col,'YYYY-MM') = month`.
 *  `month` must already be a real calendar month (assertMonth validates 01–12),
 *  so `start`/`next` are always castable to `::date`. Exported for unit tests. */
export function monthBounds(month: string): { start: string; next: string } {
  const [y, m] = month.split("-").map(Number);
  const nextY = m === 12 ? y + 1 : y;
  const nextM = m === 12 ? 1 : m + 1;
  return { start: `${month}-01`, next: `${nextY}-${String(nextM).padStart(2, "0")}-01` };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;

/** Today's date (YYYY-MM-DD) in IST — the field team's day, not UTC's. */
export function todayIst(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

/** Current month (YYYY-MM) in IST. */
export function thisMonthIst(): string {
  return todayIst().slice(0, 7);
}

export function assertDate(date: string): string {
  if (!DATE_RE.test(date)) throw new ApiError("INVALID_FIELD", "date must be YYYY-MM-DD.", 422);
  // The regex alone allows impossible values (2026-13-45); reject them before
  // they reach a `::date` cast (which would 500). Round-trip through UTC: a real
  // date survives unchanged, a normalised one (e.g. 2026-02-30 → Mar 2) differs.
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    throw new ApiError("INVALID_FIELD", "date must be a real calendar date.", 422);
  }
  return date;
}

export function assertMonth(month: string): string {
  if (!MONTH_RE.test(month)) throw new ApiError("INVALID_FIELD", "month must be YYYY-MM.", 422);
  // The regex allows 00 and 13–99; reject them before monthBounds builds a
  // `${month}-01` that fails the `::date` cast (SQLSTATE 22008 → 500).
  const m = Number(month.slice(5, 7));
  if (m < 1 || m > 12) throw new ApiError("INVALID_FIELD", "month must be a real calendar month (01–12).", 422);
  return month;
}

/** timestamptz → ISO string (client formats to IST clock time); null passes through. */
function iso(v: unknown): string | null {
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "string" && v) return v;
  return null;
}

/** date column → YYYY-MM-DD (Neon returns date as a JS Date). */
function dateStr(v: unknown): string {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "string") return v.slice(0, 10);
  return "";
}

export interface DailyAttendanceRow {
  userId: string;
  name: string;
  startTime: string | null; // ISO of earliest started_at that day, or null when absent
  endTime: string | null; // ISO the day ended — manual "End day" tap OR the auto-close cutoff
  endAuto: boolean; // true when the day was closed by the system (8 PM cap), not a manual End tap
  startOdometer: number | null; // whole-km reading entered at Start day, or null
  endOdometer: number | null; // whole-km reading entered at the manual End day, or null
  trackedDistanceKm: number | null; // GPS-measured distance that day, the odometer fallback
  present: boolean;
}

/** PostgreSQL integer → number, or null. */
function numOrNull(v: unknown): number | null {
  if (v == null) return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

/** True when the day's shown end time came from the system (the 8 PM auto-close
 *  cutoff), not a manual "End day" tap — i.e. an end exists and no manual end
 *  reaches it. (A still-running day before the cutoff has endIso null → false.) */
function endAutoFrom(endIso: string | null, manualEndIso: string | null): boolean {
  if (endIso == null) return false;
  return manualEndIso == null || new Date(manualEndIso) < new Date(endIso);
}

/** True when a YYYY-MM-DD business date is a Sunday — the default weekly off.
 *  A worked Sunday (a tracking session that day) still reads as present; an
 *  untracked Sunday defaults to week_off instead of absent. The date is already
 *  the IST business date, so its weekday is tz-independent via UTC. */
function isSunday(ymd: string): boolean {
  return new Date(`${ymd}T00:00:00Z`).getUTCDay() === 0;
}

/**
 * Daily roll-call: every active Sales Executive for `date`, with their
 * start-day time and end time. SEs with no session that day are present:false.
 * `endTime` is the manual "End day" tap, else the role's auto-close cutoff once
 * that time has passed (a forgotten day still shows worked time); still-running
 * days before the cutoff read null. The day's sessions are aggregated per user
 * in one grouped sub-select (shared `SESSION_ROWS_SQL`), then LEFT JOINed to the
 * active-SE list — so the derivation runs once, not once per SE.
 */
export async function getDailyAttendance(sql: SqlClient, date: string): Promise<DailyAttendanceRow[]> {
  const rows = (await sql`
    /* attendance_daily */
    select u.id as "userId", u.name,
      sess."startTime", sess."endTime", sess."manualEndTime",
      sess."startOdometer", sess."endOdometer", sess."trackedDistanceKm"
    from users u
    join user_roles ur on ur.user_id = u.id
    join roles r on r.id = ur.role_id
    left join (
      select s.user_id, ${sql.unsafe(SESSION_AGG_SQL)}
      from ( ${sql.unsafe(SESSION_ROWS_SQL)} where g.session_date = ${date}::date ) s
      group by s.user_id
    ) sess on sess.user_id = u.id
    where r.code = 'SALES_EXECUTIVE' and u.status = 'active'
    order by u.name
  `) as Record<string, unknown>[];

  return rows.map(mapDailyRow);
}

/** Shape one aggregated SE/day row → DailyAttendanceRow (present derived from a start). */
function mapDailyRow(r: Record<string, unknown>): DailyAttendanceRow {
  const startTime = iso(r.startTime);
  const endTime = iso(r.endTime);
  return {
    userId: String(r.userId),
    name: String(r.name),
    startTime,
    endTime,
    endAuto: endAutoFrom(endTime, iso(r.manualEndTime)),
    startOdometer: numOrNull(r.startOdometer),
    endOdometer: numOrNull(r.endOdometer),
    trackedDistanceKm: numOrNull(r.trackedDistanceKm),
    present: startTime != null,
  };
}

export interface MonthlyAttendanceRow {
  date: string; // YYYY-MM-DD
  startTime: string; // ISO of earliest started_at that day
  endTime: string | null; // ISO the day ended — manual End tap OR the auto-close cutoff
  endAuto: boolean; // true when the day was system-closed (8 PM cap), not a manual End tap
  startOdometer: number | null;
  endOdometer: number | null;
  trackedDistanceKm: number | null; // GPS-measured distance that day, the odometer fallback
}

/** Per-SE month view: one entry per day the SE started, earliest start + (when
 *  they pressed "End day") the end time of each. */
export async function getMonthlyAttendance(
  sql: SqlClient,
  userId: string,
  month: string,
): Promise<MonthlyAttendanceRow[]> {
  const { start, next } = monthBounds(month);
  const rows = (await sql`
    /* attendance_monthly */
    select s.session_date as "date", ${sql.unsafe(SESSION_AGG_SQL)}
    from ( ${sql.unsafe(SESSION_ROWS_SQL)}
      where g.user_id = ${userId}::uuid
        and g.session_date >= ${start}::date and g.session_date < ${next}::date
    ) s
    group by s.session_date
    order by s.session_date
  `) as Record<string, unknown>[];

  return rows.map((r) => {
    const endTime = iso(r.endTime);
    return {
      date: dateStr(r.date),
      startTime: iso(r.startTime) ?? "",
      endTime,
      endAuto: endAutoFrom(endTime, iso(r.manualEndTime)),
      startOdometer: numOrNull(r.startOdometer),
      endOdometer: numOrNull(r.endOdometer),
      trackedDistanceKm: numOrNull(r.trackedDistanceKm),
    };
  });
}

// ── Manual attendance grid ────────────────────────────────────────────────────
// Effective status per (SE, day): the SUPER_ADMIN's manual override if one
// exists, otherwise derived from tracking — tracked -> present, else (past
// working day) absent, and future days are left blank/locked.

export const ATTENDANCE_STATUSES = ["present", "absent", "half_day", "leave", "week_off", "holiday"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export function assertStatus(status: string): AttendanceStatus {
  if (!(ATTENDANCE_STATUSES as readonly string[]).includes(status)) {
    throw new ApiError("INVALID_FIELD", "Invalid attendance status.", 422);
  }
  return status as AttendanceStatus;
}

/** Guard a status write: the SE must be active, and the date must not be future. */
async function assertEditableTarget(sql: SqlClient, userId: string, date: string): Promise<void> {
  if (date > todayIst()) {
    throw new ApiError("INVALID_FIELD", "Cannot set attendance for a future date.", 422);
  }
  const [se] = (await sql`
    /* attendance_target_is_se */
    select u.id
    from users u
    join user_roles ur on ur.user_id = u.id
    join roles r on r.id = ur.role_id
    where u.id = ${userId}::uuid and r.code = 'SALES_EXECUTIVE' and u.status = 'active'
    limit 1
  `) as Record<string, unknown>[];
  if (!se) throw new ApiError("NOT_FOUND", "Active sales executive not found.", 404);
}

export interface AttendanceCell {
  date: string; // YYYY-MM-DD
  status: AttendanceStatus | null; // null = future/locked (blank)
  manual: boolean; // true when a SUPER_ADMIN set it (vs derived from tracking)
  tracked: boolean; // the SE had a Start-day session that day
  startTime: string | null; // ISO of earliest started_at that day, or null
  endTime: string | null; // ISO the day ended — manual End tap OR the auto-close cutoff
  endAuto: boolean; // true when the day was system-closed (8 PM cap), not a manual End tap
  startOdometer: number | null; // whole-km reading at Start day, or null
  endOdometer: number | null; // whole-km reading at the manual End day, or null
  trackedDistanceKm: number | null; // GPS-measured distance that day, the odometer fallback
  note: string | null;
}

export interface AttendanceGridRow {
  userId: string;
  name: string;
  days: AttendanceCell[];
}

/** Days of a YYYY-MM month as YYYY-MM-DD strings. */
function monthDays(month: string): string[] {
  const [y, m] = month.split("-").map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}

/**
 * The editable monthly grid: every active SE with a status for each day of the
 * month. Manual overrides win; otherwise tracked -> present, past untracked ->
 * absent, future -> null (locked). One query for SEs, one for the month's
 * tracked days, one for the month's overrides — assembled in JS.
 */
export async function getAttendanceGrid(
  sql: SqlClient,
  month: string,
): Promise<{ month: string; days: string[]; rows: AttendanceGridRow[] }> {
  const today = todayIst();
  const days = monthDays(month);

  const ses = (await sql`
    /* attendance_grid_ses */
    select u.id as "userId", u.name
    from users u
    join user_roles ur on ur.user_id = u.id
    join roles r on r.id = ur.role_id
    where r.code = 'SALES_EXECUTIVE' and u.status = 'active'
    order by u.name
  `) as Record<string, unknown>[];

  const { start, next } = monthBounds(month);
  const tracked = (await sql`
    /* attendance_grid_tracked */
    select s.user_id as "userId", s.session_date as "date", ${sql.unsafe(SESSION_AGG_SQL)}
    from ( ${sql.unsafe(SESSION_ROWS_SQL)}
      where g.session_date >= ${start}::date and g.session_date < ${next}::date
    ) s
    group by s.user_id, s.session_date
  `) as Record<string, unknown>[];

  const overrides = (await sql`
    /* attendance_grid_overrides */
    select user_id as "userId", attendance_date as "date", status, note
    from attendance
    where to_char(attendance_date, 'YYYY-MM') = ${month}
  `) as Record<string, unknown>[];

  const trackedMap = new Map<
    string,
    {
      startTime: string | null;
      endTime: string | null;
      endAuto: boolean;
      startOdometer: number | null;
      endOdometer: number | null;
      trackedDistanceKm: number | null;
    }
  >();
  for (const t of tracked) {
    const endTime = iso(t.endTime);
    trackedMap.set(`${String(t.userId)}|${dateStr(t.date)}`, {
      startTime: iso(t.startTime),
      endTime,
      endAuto: endAutoFrom(endTime, iso(t.manualEndTime)),
      startOdometer: numOrNull(t.startOdometer),
      endOdometer: numOrNull(t.endOdometer),
      trackedDistanceKm: numOrNull(t.trackedDistanceKm),
    });
  }
  const overrideMap = new Map<string, { status: AttendanceStatus; note: string | null }>();
  for (const o of overrides) {
    overrideMap.set(`${String(o.userId)}|${dateStr(o.date)}`, {
      status: o.status as AttendanceStatus,
      note: (o.note as string | null) ?? null,
    });
  }

  const rows: AttendanceGridRow[] = ses.map((u) => {
    const userId = String(u.userId);
    const cells = days.map((date): AttendanceCell => {
      const key = `${userId}|${date}`;
      const override = overrideMap.get(key);
      const times = trackedMap.get(key);
      const tracked = times != null;
      const t = {
        tracked,
        startTime: times?.startTime ?? null,
        endTime: times?.endTime ?? null,
        endAuto: times?.endAuto ?? false,
        startOdometer: times?.startOdometer ?? null,
        endOdometer: times?.endOdometer ?? null,
        trackedDistanceKm: times?.trackedDistanceKm ?? null,
      };
      if (override) {
        // Present/absent/half/leave are deliberate calls and win. But an "off"
        // marker (holiday or week_off) yields to actual work — a worked off-day
        // counts as present (so it lands in both present days and working days).
        if ((override.status === "holiday" || override.status === "week_off") && tracked) {
          return { date, status: "present", manual: false, ...t, note: null };
        }
        return { date, status: override.status, manual: true, ...t, note: override.note };
      }
      if (date > today) return { date, status: null, manual: false, ...t, note: null };
      // Derived status (no manual override): worked that day -> present (Sundays
      // included); an untracked Sunday defaults to the weekly off; any other
      // untracked past working day -> absent.
      let status: AttendanceStatus = "absent";
      if (tracked) status = "present";
      else if (isSunday(date)) status = "week_off";
      return { date, status, manual: false, ...t, note: null };
    });
    return { userId, name: String(u.name), days: cells };
  });

  return { month, days, rows };
}

/** Upsert a manual status for one (SE, day). SUPER_ADMIN only (route-guarded). */
export async function setAttendance(
  sql: SqlClient,
  input: { userId: string; date: string; status: AttendanceStatus; note: string | null; updatedBy: string },
): Promise<void> {
  await assertEditableTarget(sql, input.userId, input.date);
  await sql`
    /* attendance_upsert */
    insert into attendance (user_id, attendance_date, status, note, updated_by, updated_at)
    values (${input.userId}::uuid, ${input.date}::date, ${input.status}, ${input.note}, ${input.updatedBy}::uuid, now())
    on conflict (user_id, attendance_date) do update set
      status = excluded.status,
      note = excluded.note,
      updated_by = excluded.updated_by,
      updated_at = now()
  `;
}

/** Mark one date a 'holiday' for EVERY active Sales Executive (a company-wide
 *  holiday). Upserts in one set-based statement; returns how many SEs it hit.
 *  Future dates are rejected, matching single-cell writes. SUPER_ADMIN only
 *  (route-guarded). A worked holiday still reads as present (see the grid). */
export async function setHolidayForAllSes(
  sql: SqlClient,
  input: { date: string; note: string | null; updatedBy: string },
): Promise<number> {
  if (input.date > todayIst()) {
    throw new ApiError("INVALID_FIELD", "Cannot set attendance for a future date.", 422);
  }
  const rows = (await sql`
    /* attendance_holiday_all */
    insert into attendance (user_id, attendance_date, status, note, updated_by, updated_at)
    select u.id, ${input.date}::date, 'holiday', ${input.note}, ${input.updatedBy}::uuid, now()
    from users u
    join user_roles ur on ur.user_id = u.id
    join roles r on r.id = ur.role_id
    where r.code = 'SALES_EXECUTIVE' and u.status = 'active'
    on conflict (user_id, attendance_date) do update set
      status = excluded.status,
      note = excluded.note,
      updated_by = excluded.updated_by,
      updated_at = now()
    returning user_id
  `) as unknown[];
  return rows.length;
}

/** Clear a manual override for one (SE, day) — reverts the cell to the derived
 *  (tracking-based) status. SUPER_ADMIN only (route-guarded). */
export async function clearAttendance(sql: SqlClient, userId: string, date: string): Promise<void> {
  await sql`
    /* attendance_clear */
    delete from attendance where user_id = ${userId}::uuid and attendance_date = ${date}::date
  `;
}

// ---- time & attendance summary (per SE + Logistics, for a month) ----

export interface AttendanceSummaryRow {
  userId: string;
  name: string;
  role: string; // SALES_EXECUTIVE | LOGISTICS
  daysPresent: number;
  workingDays: number;
  /** daysPresent / workingDays, as a %. Null when workingDays is 0. */
  attendancePct: number | null;
  /** Avg hours on days that were properly ended (manual End day). Null if none. */
  avgHoursPerDay: number | null;
  /** Avg customer-visit duration in minutes. Null for Logistics / no visits. */
  avgVisitMinutes: number | null;
  /** Avg visits on the days they worked. Null when no present days. */
  avgVisitsPerDay: number | null;
  totalVisits: number;
}

/**
 * Per-person time & attendance for one month — days present + attendance %,
 * average working hours/day (start → manual end), average customer-visit
 * duration, and average visits/day. Covers SALES_EXECUTIVE + LOGISTICS (both
 * start/end their day with GPS); Logistics have no customer visits, so those
 * averages come back null. Working days = days from the 1st up to today (IST)
 * for the current month, else the whole month.
 */
export async function getAttendanceSummary(
  sql: SqlClient,
  from: string,
  to: string,
): Promise<{ workingDays: number; rows: AttendanceSummaryRow[] }> {
  const n = (v: unknown): number => {
    if (typeof v === "number") return v;
    if (typeof v === "string") return Number(v) || 0;
    return 0;
  };
  const s = (v: unknown): string => (typeof v === "string" ? v : "");

  const [boundsRows, roster, sessionRows, visitRows] = await Promise.all([
    sql`/* attendance_summary_bounds */
      select least(${to}::date, (now() at time zone 'Asia/Kolkata')::date) as "capped"`,
    sql`/* attendance_summary_roster */
      select u.id as "userId", u.name as "name", (array_agg(r.code order by r.code))[1] as "role"
      from users u
      join user_roles ur on ur.user_id = u.id
      join roles r on r.id = ur.role_id
      where r.code in ('SALES_EXECUTIVE', 'LOGISTICS') and u.status = 'active'
      group by u.id, u.name
      order by u.name`,
    sql`/* attendance_summary_sessions */
      select d.user_id as "userId", count(*)::int as "daysPresent",
        count(*) filter (where extract(dow from d.session_date) = 0)::int as "workedSundays",
        avg(d.hours) filter (where d.hours is not null) as "avgHours"
      from (
        select g.user_id, g.session_date,
          extract(epoch from (max(g.ended_at) filter (where g.ended_reason = 'manual') - min(g.started_at))) / 3600.0 as hours
        from gps_tracking_sessions g
        where g.session_date between ${from}::date and ${to}::date
        group by g.user_id, g.session_date
      ) d
      group by d.user_id`,
    sql`/* attendance_summary_visits */
      select v.executive_id as "userId", count(*)::int as "totalVisits",
        avg(v.visit_duration_minutes) filter (where v.visit_duration_minutes is not null) as "avgMinutes"
      from visits v
      where v.visit_date between ${from}::date and ${to}::date
      group by v.executive_id`,
  ]);

  const b = (boundsRows as Record<string, unknown>[])[0];
  const d0 = new Date(`${from}T00:00:00Z`);
  const capped = b?.capped instanceof Date ? b.capped : new Date(`${dateStr(b?.capped)}T00:00:00Z`);
  const workingDays = Math.max(0, Math.round((capped.getTime() - d0.getTime()) / 86400000) + 1);

  const sessByUser = new Map<string, { daysPresent: number; workedSundays: number; avgHours: number | null }>();
  for (const r of sessionRows as Record<string, unknown>[]) {
    sessByUser.set(s(r.userId), {
      daysPresent: n(r.daysPresent),
      workedSundays: n(r.workedSundays),
      avgHours: r.avgHours == null ? null : n(r.avgHours),
    });
  }

  // Sundays are the weekly off: they don't count as working days UNLESS the
  // person worked that Sunday. So per person the denominator is the non-Sunday
  // days plus the Sundays they actually worked — which keeps attendance ≤ 100%
  // and never penalises an unworked Sunday.
  let sundaysInRange = 0;
  for (let t = d0.getTime(); t <= capped.getTime(); t += 86_400_000) {
    if (new Date(t).getUTCDay() === 0) sundaysInRange += 1;
  }
  const nonSundayWorkingDays = Math.max(0, workingDays - sundaysInRange);
  const visitByUser = new Map<string, { totalVisits: number; avgMinutes: number | null }>();
  for (const r of visitRows as Record<string, unknown>[]) {
    visitByUser.set(s(r.userId), { totalVisits: n(r.totalVisits), avgMinutes: r.avgMinutes == null ? null : n(r.avgMinutes) });
  }

  const r1 = (x: number) => Math.round(x * 10) / 10;
  const rows: AttendanceSummaryRow[] = (roster as Record<string, unknown>[]).map((u) => {
    const uid = s(u.userId);
    const sess = sessByUser.get(uid);
    const vis = visitByUser.get(uid);
    const daysPresent = sess?.daysPresent ?? 0;
    const workedSundays = sess?.workedSundays ?? 0;
    const effectiveWorkingDays = nonSundayWorkingDays + workedSundays;
    const totalVisits = vis?.totalVisits ?? 0;
    return {
      userId: uid,
      name: s(u.name),
      role: s(u.role),
      daysPresent,
      workingDays: effectiveWorkingDays,
      attendancePct:
        effectiveWorkingDays > 0 ? Math.round((daysPresent / effectiveWorkingDays) * 1000) / 10 : null,
      avgHoursPerDay: sess?.avgHours == null ? null : r1(sess.avgHours),
      avgVisitMinutes: vis?.avgMinutes == null ? null : Math.round(vis.avgMinutes),
      avgVisitsPerDay: daysPresent > 0 ? r1(totalVisits / daysPresent) : null,
      totalVisits,
    };
  });

  return { workingDays, rows };
}
