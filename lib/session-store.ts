import { v4 as uuidv4 } from "uuid";
import type { ExportSession } from "@/types";
import { SESSION_TTL_MS } from "./constants";

// In-memory session store
const sessions = new Map<string, ExportSession>();
const cleanupTimers = new Map<string, ReturnType<typeof setTimeout>>();

/**
 * Creates a new export session with a unique ID and 5-minute TTL.
 * Automatically schedules cleanup when the session expires.
 */
export function createSession(): ExportSession {
  const id = uuidv4();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);

  const session: ExportSession = {
    id,
    createdAt: now,
    expiresAt,
    status: "processing",
    zipBuffer: null,
    previewHtml: null,
    stats: null,
    error: null,
  };

  sessions.set(id, session);
  scheduleCleanup(id);

  return session;
}

/**
 * Retrieves a session by ID. Returns null if the session doesn't exist or has expired.
 */
export function getSession(id: string): ExportSession | null {
  const session = sessions.get(id);
  if (!session) return null;

  // Check if session has expired
  if (new Date() > session.expiresAt) {
    deleteSession(id);
    return null;
  }

  return session;
}

/**
 * Updates an existing session with partial data.
 * No-op if the session doesn't exist.
 */
export function updateSession(
  id: string,
  updates: Partial<ExportSession>
): void {
  const session = sessions.get(id);
  if (!session) return;

  // Merge updates into the existing session (excluding id to prevent overwrite)
  const { id: _id, ...safeUpdates } = updates;
  Object.assign(session, safeUpdates);
  sessions.set(id, session);
}

/**
 * Schedules automatic cleanup of a session after its TTL expires.
 */
function scheduleCleanup(id: string): void {
  const timer = setTimeout(() => {
    deleteSession(id);
  }, SESSION_TTL_MS);

  // Unref the timer so it doesn't prevent Node.js from exiting
  if (timer.unref) {
    timer.unref();
  }

  cleanupTimers.set(id, timer);
}

/**
 * Deletes a session and clears its cleanup timer.
 */
function deleteSession(id: string): void {
  sessions.delete(id);

  const timer = cleanupTimers.get(id);
  if (timer) {
    clearTimeout(timer);
    cleanupTimers.delete(id);
  }
}
