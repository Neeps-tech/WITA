import crypto from "crypto";
import { DuplicateError, getBackendName, insertRow, listRows } from "@/lib/db";

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function duplicateEmailError() {
  const duplicate = new Error("This email is already subscribed.");
  duplicate.code = "DUPLICATE_EMAIL";
  return duplicate;
}

export async function listNewsletterSubscribers() {
  return listRows("newsletterSubscribers");
}

export async function createNewsletterSubscriber(payload) {
  const email = normalizeText(payload?.email).toLowerCase();
  if (!email || !isValidEmail(email) || email.length > 254) {
    throw new Error("A valid email address is required.");
  }

  // Postgres enforces uniqueness with an index; the JSON fallback checks by hand.
  if (getBackendName() === "json") {
    const current = await listRows("newsletterSubscribers");
    if (current.some((item) => normalizeText(item.email).toLowerCase() === email)) {
      throw duplicateEmailError();
    }
  }

  try {
    return await insertRow("newsletterSubscribers", {
      id: crypto.randomUUID(),
      email,
      source: "newsletter-form",
      createdAt: new Date().toISOString()
    });
  } catch (error) {
    if (error instanceof DuplicateError) {
      throw duplicateEmailError();
    }
    throw error;
  }
}
