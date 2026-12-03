import crypto from "crypto";
import { deleteRow, findRow, insertRow, listColumn, listRows, updateRow } from "@/lib/db";

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function formatDate(value) {
  const parsed = normalizeText(value);
  if (parsed) {
    return parsed;
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric"
  }).format(new Date());
}

function makeSlug(value) {
  const base = normalizeText(value)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  if (base) {
    return base;
  }

  return `news-${Date.now()}`;
}

async function ensureUniqueSlug(slug, excludeId) {
  const taken = new Set(
    (await listColumn("news", "slug"))
      .filter((item) => !excludeId || item.id !== excludeId)
      .map((item) => item.slug)
  );

  const base = makeSlug(slug);
  let candidate = base;
  let counter = 2;

  while (taken.has(candidate)) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }

  return candidate;
}

export async function listNews() {
  return listRows("news");
}

export async function getNewsBySlug(slug) {
  const target = normalizeText(slug);
  if (!target) {
    return null;
  }
  return findRow("news", "slug", target);
}

export async function createNews(payload) {
  const title = normalizeText(payload?.title);
  const summary = normalizeText(payload?.summary);
  const excerpt = normalizeText(payload?.excerpt);
  const category = normalizeText(payload?.category) || "General";
  const date = formatDate(payload?.date);

  if (!title) {
    throw new Error("Title is required.");
  }

  if (!summary) {
    throw new Error("Summary is required.");
  }

  const createdAt = new Date().toISOString();

  return insertRow("news", {
    id: crypto.randomUUID(),
    slug: await ensureUniqueSlug(payload?.slug || title),
    date,
    category,
    title,
    summary,
    excerpt,
    createdAt,
    updatedAt: createdAt
  });
}

export async function updateNews(id, payload) {
  const recordId = normalizeText(id);
  if (!recordId) {
    throw new Error("News id is required.");
  }

  const existing = await findRow("news", "id", recordId);
  if (!existing) {
    throw new Error("News item not found.");
  }

  const title = normalizeText(payload?.title) || existing.title;
  const summary = normalizeText(payload?.summary) || existing.summary;

  const updated = await updateRow("news", recordId, {
    title,
    summary,
    excerpt: normalizeText(payload?.excerpt) || existing.excerpt || "",
    category: normalizeText(payload?.category) || existing.category || "General",
    date: formatDate(payload?.date || existing.date),
    slug: await ensureUniqueSlug(payload?.slug || title || existing.slug, recordId),
    updatedAt: new Date().toISOString()
  });

  if (!updated) {
    throw new Error("News item not found.");
  }
  return updated;
}

export async function deleteNews(id) {
  const recordId = normalizeText(id);
  const removed = await deleteRow("news", recordId);

  if (!removed) {
    throw new Error("News item not found.");
  }

  return { id: recordId };
}
