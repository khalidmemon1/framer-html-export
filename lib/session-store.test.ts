import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createSession, getSession, updateSession } from "./session-store";

describe("session-store", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("createSession", () => {
    it("creates a session with a valid UUID", () => {
      const session = createSession();
      // UUID v4 format
      expect(session.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      );
    });

    it("creates a session with processing status", () => {
      const session = createSession();
      expect(session.status).toBe("processing");
    });

    it("creates a session with null fields for zipBuffer, previewHtml, stats, error", () => {
      const session = createSession();
      expect(session.zipBuffer).toBeNull();
      expect(session.previewHtml).toBeNull();
      expect(session.stats).toBeNull();
      expect(session.error).toBeNull();
    });

    it("sets expiresAt to 5 minutes after createdAt", () => {
      const session = createSession();
      const diff = session.expiresAt.getTime() - session.createdAt.getTime();
      expect(diff).toBe(5 * 60 * 1000);
    });
  });

  describe("getSession", () => {
    it("returns the session by ID", () => {
      const session = createSession();
      const retrieved = getSession(session.id);
      expect(retrieved).not.toBeNull();
      expect(retrieved!.id).toBe(session.id);
    });

    it("returns null for a non-existent session", () => {
      const result = getSession("non-existent-id");
      expect(result).toBeNull();
    });

    it("returns null for an expired session", () => {
      const session = createSession();
      // Advance time past the 5-minute TTL
      vi.advanceTimersByTime(5 * 60 * 1000 + 1);
      const result = getSession(session.id);
      expect(result).toBeNull();
    });
  });

  describe("updateSession", () => {
    it("updates session fields", () => {
      const session = createSession();
      updateSession(session.id, { status: "complete" });
      const updated = getSession(session.id);
      expect(updated!.status).toBe("complete");
    });

    it("does not overwrite the session id", () => {
      const session = createSession();
      updateSession(session.id, { id: "hacked-id" } as Partial<typeof session>);
      const updated = getSession(session.id);
      expect(updated!.id).toBe(session.id);
    });

    it("is a no-op for non-existent sessions", () => {
      // Should not throw
      expect(() => updateSession("non-existent", { status: "error" })).not.toThrow();
    });

    it("can update multiple fields at once", () => {
      const session = createSession();
      updateSession(session.id, {
        status: "complete",
        previewHtml: "<html></html>",
        stats: {
          pagesExported: 1,
          assetsDownloaded: 5,
          totalSizeBytes: 1024,
          durationMs: 3000,
        },
      });
      const updated = getSession(session.id);
      expect(updated!.status).toBe("complete");
      expect(updated!.previewHtml).toBe("<html></html>");
      expect(updated!.stats!.pagesExported).toBe(1);
    });
  });

  describe("automatic cleanup", () => {
    it("removes session after TTL expires", () => {
      const session = createSession();
      expect(getSession(session.id)).not.toBeNull();

      // Advance time past the TTL
      vi.advanceTimersByTime(5 * 60 * 1000);

      // Session should be cleaned up by the timer
      // getSession also checks expiry, but the timer should have already deleted it
      expect(getSession(session.id)).toBeNull();
    });
  });
});
