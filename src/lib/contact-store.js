import crypto from "crypto";
import { insertRow, listRows } from "@/lib/db";

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function listContactMessages() {
  return listRows("contactMessages");
}

export async function createContactMessage(payload) {
  const fullName = normalizeText(payload?.fullName);
  const email = normalizeText(payload?.email).toLowerCase();
  const organization = normalizeText(payload?.organization);
  const message = normalizeText(payload?.message);

  if (!fullName) {
    throw new Error("Full name is required.");
  }
  if (!email || !isValidEmail(email)) {
    throw new Error("A valid email address is required.");
  }
  if (!message) {
    throw new Error("Message is required.");
  }
  if (fullName.length > 200 || organization.length > 200 || message.length > 5000) {
    throw new Error("Message is too long.");
  }

  return insertRow("contactMessages", {
    id: crypto.randomUUID(),
    fullName,
    email,
    organization,
    message,
    source: "contact-form",
    createdAt: new Date().toISOString()
  });
}
