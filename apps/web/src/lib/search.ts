/**
 * Punctuation/space-insensitive text search, used by every client-side search
 * box so a hyphen, slash, or space in the query or the data never breaks a
 * match. Both sides are reduced to a lowercase alphanumeric "key" (letters +
 * numbers only) and compared by substring — so `gl4`, `GL-4`, and `g l 4` all
 * find `GL-4`, and `20w40` finds `20W-40`. Mirrors the server's `searchKey`
 * (`apps/api/src/lib/pagination.ts`).
 */

/**
 * The "keep only lowercase letters + digits" character class. This is the web
 * twin of the server's `SEARCH_ALNUM_STRIP` (`apps/api/src/lib/pagination.ts`);
 * the two packages can't share a module yet (`packages/shared` is empty), so if
 * the rule ever changes (e.g. to keep `.` or `&`), BOTH must change together or
 * a client picker and the server list it mirrors will disagree on matches.
 */
const ALNUM_STRIP_RE = /[^a-z0-9]+/g;

/** Reduce text to lowercase letters + numbers only (drops spaces, hyphens, all punctuation). */
export function searchKey(s: string): string {
  return s.toLowerCase().replace(ALNUM_STRIP_RE, "");
}

/** Candidate matches the (already-normalized) query key. Empty query → matches all. */
export function searchMatch(candidate: string, queryKey: string): boolean {
  return queryKey === "" || searchKey(candidate).includes(queryKey);
}

/** Any of the fields matches the query key (mirrors a server columns-OR). */
export function searchMatchAny(fields: Array<string | null | undefined>, queryKey: string): boolean {
  return queryKey === "" || fields.some((f) => searchKey(f ?? "").includes(queryKey));
}
