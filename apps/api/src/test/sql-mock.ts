/**
 * Test harness: a fake Neon `SqlClient` for unit-testing services without a DB.
 *
 * Services tag every query with a `/* comment *\/` (project convention). This mock
 * routes each tagged-template call to a canned response keyed by that tag, so a
 * test says "when the service runs `/* list_things *\/`, return these rows" and
 * drives the service's branches (found / not-found / error) deterministically.
 *
 *   const sql = makeSql({
 *     get_customer: [{ id: "c1" }],          // first row drives the happy path
 *     checkin_open_visit_guard: [],          // empty → "no open visit" branch
 *     create_visit: () => { throw new Error("boom"); }, // error path
 *   });
 *
 * `sql.transaction([...])` resolves its statements; `sql.unsafe(text)` routes on a
 * synthetic `/*unsafe*\/` tag. `sql.calls` records every query for assertions.
 */
import type { SqlClient } from "../lib/db";

export type Row = Record<string, unknown>;
/** Rows to return, or a function of the call (its tag, params, raw text). */
export type QueryResponder = Row[] | ((ctx: { tag: string; params: unknown[]; text: string }) => Row[]);

export interface RecordedCall {
  tag: string;
  text: string;
  params: unknown[];
}

const TAG = /\/\*\s*([a-z0-9_]+)\s*\*\//i;

function tagOf(text: string): string {
  return TAG.exec(text)?.[1] ?? "";
}

/** A composable raw-SQL fragment produced by `sql.unsafe(text)` (e.g. the shared
 * `netOilLitres` expression). Interpolated into a parent query it is spliced
 * into the recorded SQL (not treated as a bound param), mirroring how the real
 * driver inlines an `unsafe` fragment; awaited on its own it runs like a query
 * (real neon's `.unsafe` is awaitable), resolving by the text's `/* tag *\/`. */
interface SqlFragment extends PromiseLike<Row[]> {
  __frag: true;
  text: string;
}

function isFragment(v: unknown): v is SqlFragment {
  return typeof v === "object" && v !== null && (v as SqlFragment).__frag === true;
}

/**
 * Render a tagged-template call to the `{ text, params }` the real driver would
 * build. Non-fragment interpolations become ` ? ` placeholders with the value
 * recorded as a param (matching the historical `strings.join(" ? ")`); an
 * `unsafe` fragment is spliced in textually, so composed SQL — like the shared
 * net-oil-litres expression — appears verbatim in the recorded query.
 */
function render(strings: readonly string[], values: unknown[]): { text: string; params: unknown[] } {
  let text = strings[0] ?? "";
  const params: unknown[] = [];
  values.forEach((v, i) => {
    if (isFragment(v)) {
      text += v.text;
    } else {
      text += " ? ";
      params.push(v);
    }
    text += strings[i + 1] ?? "";
  });
  return { text, params };
}

/** Build a mock SqlClient. `responses` maps a query's `/* tag *\/` to its rows. */
export function makeSql(responses: Record<string, QueryResponder> = {}): SqlClient & { calls: RecordedCall[] } {
  const calls: RecordedCall[] = [];

  const resolve = (text: string, params: unknown[]): Row[] => {
    const tag = tagOf(text);
    const r = responses[tag];
    if (r === undefined) return [];
    return typeof r === "function" ? r({ tag, params, text }) : r;
  };

  const fn = ((strings: TemplateStringsArray, ...values: unknown[]): Promise<Row[]> => {
    // Neon also allows calling `sql(...)` as a fragment/bulk helper (not a tagged
    // template). Those are only ever interpolated into another query, never
    // awaited on their own — return an inert marker.
    if (!Array.isArray((strings as unknown as { raw?: unknown }).raw)) {
      return { __fragment: true, strings, values } as unknown as Promise<Row[]>;
    }
    // `render` splices any interpolated `unsafe` fragment's SQL into the text
    // (so the recorded query matches what the real driver sends) and records the
    // rest as ` ? ` params.
    const { text, params } = render(strings as readonly string[], values);
    calls.push({ tag: tagOf(text), text, params });
    return Promise.resolve(resolve(text, params));
  }) as unknown as SqlClient & { calls: RecordedCall[] };

  (fn as unknown as { transaction: (s: unknown[]) => Promise<unknown[]> }).transaction = async (stmts) =>
    Promise.all(stmts as Promise<unknown>[]);
  // `sql.unsafe(text)` is a raw-SQL fragment: interpolated into a parent query it
  // is inlined by `render` (never recorded as its own call); awaited standalone it
  // runs like a query (resolving by the text's `/* tag */`), matching real neon's
  // awaitable `.unsafe`.
  (fn as unknown as { unsafe: (t: string) => SqlFragment }).unsafe = (text) => ({
    __frag: true,
    text,
    then: (onF, onR) => Promise.resolve(resolve(text, [])).then(onF, onR),
  });
  // Neon's parameterized form `sql.query(text, params)` — routes on the text's
  // `/* tag *\/` just like a tagged template, and is recorded in `calls`.
  (fn as unknown as { query: (t: string, p?: unknown[]) => Promise<Row[]> }).query = (text, p = []) => {
    calls.push({ tag: tagOf(text), text, params: p });
    return Promise.resolve(resolve(text, p));
  };
  fn.calls = calls;

  return fn;
}

/** True if a query with the given `/* tag *\/` was executed on this mock. */
export function calledTag(sql: { calls: RecordedCall[] }, tag: string): boolean {
  return sql.calls.some((c) => c.tag === tag);
}
