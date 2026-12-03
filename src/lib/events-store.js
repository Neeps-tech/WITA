import crypto from "crypto";
import { deleteRow, findRow, insertRow, listRows, updateRow } from "@/lib/db";

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

export async function listEvents() {
  return listRows("events");
}

export async function createEvent(payload) {
  const day = normalizeText(payload?.day);
  const month = normalizeText(payload?.month);
  const title = normalizeText(payload?.title);
  const schedule = normalizeText(payload?.schedule);
  const venue = normalizeText(payload?.venue);

  if (!day || !month || !title || !schedule || !venue) {
    throw new Error("Day, month, title, schedule, and venue are required.");
  }

  const now = new Date().toISOString();
  return insertRow("events", {
    id: crypto.randomUUID(),
    day,
    month,
    title,
    schedule,
    venue,
    createdAt: now,
    updatedAt: now
  });
}

export async function updateEvent(id, payload) {
  const eventId = normalizeText(id);
  if (!eventId) {
    throw new Error("Event id is required.");
  }

  const existing = await findRow("events", "id", eventId);
  if (!existing) {
    throw new Error("Event not found.");
  }

  const updated = await updateRow("events", eventId, {
    day: normalizeText(payload?.day) || existing.day,
    month: normalizeText(payload?.month) || existing.month,
    title: normalizeText(payload?.title) || existing.title,
    schedule: normalizeText(payload?.schedule) || existing.schedule,
    venue: normalizeText(payload?.venue) || existing.venue,
    updatedAt: new Date().toISOString()
  });

  if (!updated) {
    throw new Error("Event not found.");
  }
  return updated;
}

export async function deleteEvent(id) {
  const eventId = normalizeText(id);
  const removed = await deleteRow("events", eventId);

  if (!removed) {
    throw new Error("Event not found.");
  }

  return { id: eventId };
}
