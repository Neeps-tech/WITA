// Copies the existing data/*.json content into Supabase.
// Usage: npm run db:seed   (reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from .env.local)
//
// Upserts by id, so it is safe to run more than once. Gallery images that only exist
// under public/uploads are not copied; re-upload those from the admin dashboard.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY (check .env.local).");
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });

const SOURCES = [
  { file: "news.json", table: "news" },
  { file: "events.json", table: "events" },
  { file: "contact-messages.json", table: "contact_messages" },
  { file: "newsletter-subscribers.json", table: "newsletter_subscribers" }
];

const toSnake = (key) => key.replace(/[A-Z]/g, (char) => `_${char.toLowerCase()}`);
const toRow = (record) =>
  Object.fromEntries(Object.entries(record).map(([key, value]) => [toSnake(key), value]));

async function readItems(file) {
  try {
    const parsed = JSON.parse(await readFile(path.join(process.cwd(), "data", file), "utf-8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

let failed = false;

for (const { file, table } of SOURCES) {
  const items = await readItems(file);
  if (items.length === 0) {
    console.log(`- ${table}: nothing to import`);
    continue;
  }

  const { error } = await supabase.from(table).upsert(items.map(toRow), { onConflict: "id" });
  if (error) {
    failed = true;
    console.error(`x ${table}: ${error.message}`);
  } else {
    console.log(`✓ ${table}: ${items.length} row(s)`);
  }
}

if (failed) {
  console.error("\nSome tables failed. Did you run supabase/schema.sql in the SQL Editor first?");
  process.exit(1);
}
console.log("\nDone.");
