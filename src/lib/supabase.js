import { createClient } from "@supabase/supabase-js";

// Server-side only. The service-role key bypasses Row Level Security, so it must
// never be exposed to the browser (do NOT prefix these vars with NEXT_PUBLIC_).

let cachedClient = null;

export function isSupabaseConfigured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function getSupabase() {
  if (!isSupabaseConfigured()) {
    throw new Error(
      "Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY."
    );
  }

  if (!cachedClient) {
    cachedClient = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      {
        auth: { persistSession: false, autoRefreshToken: false },
        // Next.js caches fetch() in server components by default; data here must
        // always be fresh (admin edits, new sign-ups).
        global: {
          fetch: (input, init) => fetch(input, { ...init, cache: "no-store" })
        }
      }
    );
  }

  return cachedClient;
}

export const GALLERY_BUCKET = process.env.SUPABASE_GALLERY_BUCKET || "gallery";
