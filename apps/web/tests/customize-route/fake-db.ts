// In-memory `projects`, `widget_configs` and account plans behind fake owner
// and service Supabase clients. The owner client applies RLS like the real
// policies (rows in projects the token's `sub` owns; read only). The service
// client sees every row and may update widget_configs.
import type { Tables } from "@askwell/db";

type ProjectRow = Tables<"projects">;
type ConfigRow = Tables<"widget_configs">;
type DbError = { code: string; message: string };

export const store = {
  projects: [] as ProjectRow[],
  configs: [] as ConfigRow[],
  plans: new Map<string, "free" | "pro">(),
  /** Whose token the owner client carries; null = signed out (anon). */
  sub: null as string | null,
  /** Every call, as "owner:<table>:<op>" or "service:<table>:<op>". */
  calls: [] as string[],
  /** Every service update payload. */
  updates: [] as Partial<ConfigRow>[],
  /** Force the next service update to fail. */
  serviceError: null as DbError | null,
  seq: 0,
};

export function resetStore() {
  store.projects = [];
  store.configs = [];
  store.plans.clear();
  store.sub = null;
  store.calls = [];
  store.updates = [];
  store.serviceError = null;
  store.seq = 0;
}

/** A project with its default widget_configs row, as create_project makes. */
export function addProject(owner: string): ProjectRow {
  store.seq += 1;
  const n = String(store.seq).padStart(12, "0");
  const row: ProjectRow = {
    id: `00000000-0000-4000-8000-${n}`,
    owner_id: owner,
    name: `Project ${store.seq}`,
    public_key: `pk_${n.padEnd(24, "x")}`,
    messages_used: 0,
    period_start: "2026-11-01T00:00:00+00:00",
    created_at: "2026-11-01T00:00:00+00:00",
  };
  store.projects.push(row);
  store.configs.push({
    project_id: row.id,
    button_color: "#000000",
    position: "bottom-right",
    label: "Chat with us",
    animation: "fade",
    header_text: "Ask us anything",
    show_badge: true,
  });
  return row;
}

export const configOf = (projectId: string) =>
  store.configs.find((c) => c.project_id === projectId);

function pick<R extends object>(row: R, cols: string) {
  const names = cols.split(",").map((c) => c.trim());
  return Object.fromEntries(names.map((c) => [c, row[c as keyof R]]));
}

type Table = "projects" | "widget_configs";

function rowsFor(table: Table, asOwner: boolean): object[] {
  const visible = (projectId: string) =>
    !asOwner ||
    (store.sub !== null &&
      store.projects.some(
        (p) => p.id === projectId && p.owner_id === store.sub,
      ));
  return table === "projects"
    ? store.projects.filter((p) => visible(p.id))
    : store.configs.filter((c) => visible(c.project_id));
}

function builder(who: "owner" | "service", table: Table) {
  const asOwner = who === "owner";
  let op: "select" | "update" = "select";
  let cols = "*";
  let patch: Partial<ConfigRow> | null = null;
  const filters: [string, unknown][] = [];

  const run = () => {
    store.calls.push(`${who}:${table}:${op}`);
    if (op === "update") {
      if (asOwner) {
        // Owners may not write widget_configs: RLS matches no row.
        return { data: null, error: null };
      }
      if (store.serviceError) {
        const error = store.serviceError;
        store.serviceError = null;
        return { data: null, error };
      }
      store.updates.push({ ...patch });
    }
    const rows = rowsFor(table, asOwner).filter((r) =>
      filters.every(([k, v]) => (r as Record<string, unknown>)[k] === v),
    );
    if (op === "update") for (const r of rows) Object.assign(r, patch);
    const row = rows[0];
    return { data: row ? pick(row, cols) : null, error: null };
  };

  const b = {
    select(c: string) {
      cols = c;
      return b;
    },
    update(p: Partial<ConfigRow>) {
      op = "update";
      patch = p;
      return b;
    },
    eq(k: string, v: unknown) {
      filters.push([k, v]);
      return b;
    },
    maybeSingle: async () => run(),
  };
  return b;
}

export function createOwnerClient() {
  return { from: (t: Table) => builder("owner", t) };
}

export function createServiceClient() {
  return { from: (t: Table) => builder("service", t) };
}
