import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import { readJsonArray, resolveDataFile, writeJsonArray } from "@/lib/json-store";

// A tiny table gateway used by every *-store.js module.
//
// - With SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY set, rows live in Supabase Postgres.
// - Without them (local dev only), rows fall back to data/*.json so the site still runs.
//   The JSON fallback refuses writes in production, where the filesystem isn't persistent.
//
// Records are camelCase in the app and snake_case in Postgres; this module converts.

const TABLES = {
  news: { table: "news", file: "news.json" },
  events: { table: "events", file: "events.json" },
  contactMessages: { table: "contact_messages", file: "contact-messages.json" },
  newsletterSubscribers: { table: "newsletter_subscribers", file: "newsletter-subscribers.json" },
  galleryItems: { table: "gallery_items", file: "gallery.json" }
};

export class DuplicateError extends Error {
  constructor(message) {
    super(message);
    this.code = "DUPLICATE";
  }
}

function toSnake(key) {
  return key.replace(/[A-Z]/g, (char) => `_${char.toLowerCase()}`);
}

function toCamel(key) {
  return key.replace(/_([a-z])/g, (_, char) => char.toUpperCase());
}

function mapKeys(record, fn) {
  if (!record) {
    return record;
  }
  return Object.fromEntries(Object.entries(record).map(([key, value]) => [fn(key), value]));
}

export const toRow = (record) => mapKeys(record, toSnake);
export const fromRow = (row) => mapKeys(row, toCamel);

function resolve(name) {
  const config = TABLES[name];
  if (!config) {
    throw new Error(`Unknown table: ${name}`);
  }
  return config;
}

function byNewest(first, second) {
  return new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime();
}

function assertJsonWritable() {
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Database is not configured: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY."
    );
  }
}

function raise(error) {
  // 23505 = Postgres unique_violation
  if (error?.code === "23505") {
    throw new DuplicateError(error.message);
  }
  throw new Error(error?.message || "Database request failed.");
}

export function getBackendName() {
  return isSupabaseConfigured() ? "supabase" : "json";
}

export async function listRows(name) {
  const { table, file } = resolve(name);

  if (!isSupabaseConfigured()) {
    const items = await readJsonArray(resolveDataFile(file));
    return items.sort(byNewest);
  }

  const { data, error } = await getSupabase()
    .from(table)
    .select("*")
    .order("created_at", { ascending: false });
  if (error) raise(error);
  return data.map(fromRow);
}

export async function findRow(name, field, value) {
  const { table, file } = resolve(name);

  if (!isSupabaseConfigured()) {
    const items = await readJsonArray(resolveDataFile(file));
    return items.find((item) => item[field] === value) || null;
  }

  const { data, error } = await getSupabase()
    .from(table)
    .select("*")
    .eq(toSnake(field), value)
    .maybeSingle();
  if (error) raise(error);
  return fromRow(data);
}

export async function insertRow(name, record) {
  const { table, file } = resolve(name);

  if (!isSupabaseConfigured()) {
    assertJsonWritable();
    const path = resolveDataFile(file);
    const current = await readJsonArray(path);
    await writeJsonArray(path, [record, ...current]);
    return record;
  }

  const { data, error } = await getSupabase()
    .from(table)
    .insert(toRow(record))
    .select()
    .single();
  if (error) raise(error);
  return fromRow(data);
}

export async function updateRow(name, id, changes) {
  const { table, file } = resolve(name);

  if (!isSupabaseConfigured()) {
    assertJsonWritable();
    const path = resolveDataFile(file);
    const current = await readJsonArray(path);
    const index = current.findIndex((item) => item.id === id);
    if (index === -1) {
      return null;
    }
    current[index] = { ...current[index], ...changes };
    await writeJsonArray(path, current);
    return current[index];
  }

  const { data, error } = await getSupabase()
    .from(table)
    .update(toRow(changes))
    .eq("id", id)
    .select()
    .maybeSingle();
  if (error) raise(error);
  return fromRow(data);
}

/** Deletes a row and returns it, or null if it didn't exist. */
export async function deleteRow(name, id) {
  const { table, file } = resolve(name);

  if (!isSupabaseConfigured()) {
    assertJsonWritable();
    const path = resolveDataFile(file);
    const current = await readJsonArray(path);
    const index = current.findIndex((item) => item.id === id);
    if (index === -1) {
      return null;
    }
    const [removed] = current.splice(index, 1);
    await writeJsonArray(path, current);
    return removed;
  }

  const { data, error } = await getSupabase()
    .from(table)
    .delete()
    .eq("id", id)
    .select()
    .maybeSingle();
  if (error) raise(error);
  return fromRow(data);
}

/** Lists the slugs already used, for generating unique news slugs. */
export async function listColumn(name, field) {
  const { table, file } = resolve(name);

  if (!isSupabaseConfigured()) {
    const items = await readJsonArray(resolveDataFile(file));
    return items.map((item) => ({ id: item.id, [field]: item[field] }));
  }

  const { data, error } = await getSupabase().from(table).select(`id, ${toSnake(field)}`);
  if (error) raise(error);
  return data.map(fromRow);
}
