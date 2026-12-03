import crypto from "crypto";
import path from "path";
import { promises as fs } from "fs";
import { deleteRow, insertRow, listRows } from "@/lib/db";
import { GALLERY_BUCKET, getSupabase, isSupabaseConfigured } from "@/lib/supabase";

// Images go to the Supabase Storage "gallery" bucket when Supabase is configured,
// otherwise to public/uploads/gallery for local development.
const LOCAL_UPLOAD_DIR = path.join(process.cwd(), "public", "uploads", "gallery");

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function safeBaseName(value) {
  const normalized = normalizeText(value).toLowerCase();
  const stripped = normalized
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return stripped || `image-${Date.now()}`;
}

function splitNameAndExt(filename) {
  const dotIndex = filename.lastIndexOf(".");
  if (dotIndex <= 0) {
    return { name: filename, ext: "" };
  }
  return {
    name: filename.slice(0, dotIndex),
    ext: filename.slice(dotIndex).toLowerCase()
  };
}

async function storeFile(filename, bytes, mimeType) {
  if (isSupabaseConfigured()) {
    const storage = getSupabase().storage.from(GALLERY_BUCKET);
    const { error } = await storage.upload(filename, Buffer.from(bytes), {
      contentType: mimeType,
      upsert: false
    });
    if (error) {
      throw new Error(`Image upload failed: ${error.message}`);
    }
    return storage.getPublicUrl(filename).data.publicUrl;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("Image storage is not configured: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
  }
  await fs.mkdir(LOCAL_UPLOAD_DIR, { recursive: true });
  await fs.writeFile(path.join(LOCAL_UPLOAD_DIR, filename), Buffer.from(bytes));
  return `/uploads/gallery/${filename}`;
}

async function removeFile(filename) {
  if (isSupabaseConfigured()) {
    const { error } = await getSupabase().storage.from(GALLERY_BUCKET).remove([filename]);
    if (error) {
      throw new Error(`Image delete failed: ${error.message}`);
    }
    return;
  }

  try {
    await fs.unlink(path.join(LOCAL_UPLOAD_DIR, path.basename(filename)));
  } catch (error) {
    if (error?.code !== "ENOENT") {
      throw error;
    }
  }
}

export async function listGalleryItems() {
  return listRows("galleryItems");
}

export async function saveUploadedImage({ originalName, mimeType, size, bytes, caption }) {
  const parsed = splitNameAndExt(originalName || "image");
  const base = safeBaseName(parsed.name);
  const extension = parsed.ext || ".jpg";
  const filename = `${base}-${Date.now()}${extension}`;
  const type = normalizeText(mimeType) || "application/octet-stream";

  const url = await storeFile(filename, bytes, type);

  try {
    return await insertRow("galleryItems", {
      id: crypto.randomUUID(),
      filename,
      originalName: normalizeText(originalName) || filename,
      url,
      mimeType: type,
      size: Number(size) || 0,
      caption: normalizeText(caption),
      createdAt: new Date().toISOString()
    });
  } catch (error) {
    // Don't leave an orphaned file if the database insert fails.
    await removeFile(filename).catch(() => {});
    throw error;
  }
}

export async function deleteGalleryItem(id) {
  const removed = await deleteRow("galleryItems", normalizeText(id));

  if (!removed) {
    throw new Error("Gallery item not found.");
  }

  await removeFile(removed.filename);
  return removed;
}
