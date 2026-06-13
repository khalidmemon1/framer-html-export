import { describe, it, expect, vi, beforeEach } from "vitest";
import { validateUrl } from "./url-validator";

// Mock global fetch
const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

beforeEach(() => {
  mockFetch.mockReset();
});

describe("validateUrl", () => {
  describe("empty and invalid inputs", () => {
    it("rejects empty string", async () => {
      const result = await validateUrl("");
      expect(result.isValid).toBe(false);
      expect(result.error).toContain("cannot be empty");
    });

    it("rejects whitespace-only string", async () => {
      const result = await validateUrl("   ");
      expect(result.isValid).toBe(false);
      expect(result.error).toContain("cannot be empty");
    });

    it("rejects non-URL string", async () => {
      const result = await validateUrl("not a url");
      expect(result.isValid).toBe(false);
      expect(result.error).toContain("valid URL");
    });

    it("rejects HTTP URLs (non-HTTPS)", async () => {
      const result = await validateUrl("http://mysite.framer.app");
      expect(result.isValid).toBe(false);
      expect(result.error).toContain("HTTPS");
    });

    it("rejects FTP URLs", async () => {
      const result = await validateUrl("ftp://mysite.framer.app");
      expect(result.isValid).toBe(false);
      expect(result.error).toContain("HTTPS");
    });
  });

  describe("known Framer domains", () => {
    it("accepts *.framer.app domains", async () => {
      const result = await validateUrl("https://mysite.framer.app");
      expect(result.isValid).toBe(true);
      expect(result.normalizedUrl).toBe("https://mysite.framer.app");
    });

    it("accepts *.framer.website domains", async () => {
      const result = await validateUrl("https://mysite.framer.website");
      expect(result.isValid).toBe(true);
      expect(result.normalizedUrl).toBe("https://mysite.framer.website");
    });

    it("accepts framer.app with subpath", async () => {
      const result = await validateUrl("https://mysite.framer.app/about");
      expect(result.isValid).toBe(true);
      expect(result.normalizedUrl).toBe("https://mysite.framer.app/about");
    });

    it("normalizes trailing slash", async () => {
      const result = await validateUrl("https://mysite.framer.app/");
      expect(result.isValid).toBe(true);
      expect(result.normalizedUrl).toBe("https://mysite.framer.app");
    });

    it("accepts hyphenated subdomains", async () => {
      const result = await validateUrl("https://my-cool-site.framer.app");
      expect(result.isValid).toBe(true);
      expect(result.normalizedUrl).toBe("https://my-cool-site.framer.app");
    });
  });

  describe("custom domains with Framer meta tags", () => {
    it("accepts custom domain with Framer generator meta tag", async () => {
      mockFetch
        .mockResolvedValueOnce({ ok: true }) // HEAD request
        .mockResolvedValueOnce({
          ok: true,
          text: async () =>
            '<html><head><meta name="generator" content="Framer"></head><body></body></html>',
        }); // GET request

      const result = await validateUrl("https://mycustomsite.com");
      expect(result.isValid).toBe(true);
      expect(result.normalizedUrl).toBe("https://mycustomsite.com");
    });

    it("rejects custom domain without Framer meta tag", async () => {
      mockFetch
        .mockResolvedValueOnce({ ok: true }) // HEAD request
        .mockResolvedValueOnce({
          ok: true,
          text: async () =>
            "<html><head><title>Not Framer</title></head><body></body></html>",
        }); // GET request

      const result = await validateUrl("https://notframer.com");
      expect(result.isValid).toBe(false);
      expect(result.error).toContain("doesn't appear to be a Framer site");
    });

    it("rejects unreachable custom domain (HEAD fails)", async () => {
      mockFetch.mockResolvedValueOnce({ ok: false, status: 404 });

      const result = await validateUrl("https://deadsite.com");
      expect(result.isValid).toBe(false);
      expect(result.error).toContain("Unable to reach");
      expect(result.error).toContain("404");
    });

    it("handles network errors gracefully", async () => {
      mockFetch.mockRejectedValueOnce(new Error("Network error"));

      const result = await validateUrl("https://offline.com");
      expect(result.isValid).toBe(false);
      expect(result.error).toContain("Unable to reach");
    });

    it("handles timeout errors", async () => {
      const timeoutError = new Error("Timeout");
      timeoutError.name = "TimeoutError";
      mockFetch.mockRejectedValueOnce(timeoutError);

      const result = await validateUrl("https://slowsite.com");
      expect(result.isValid).toBe(false);
      expect(result.error).toContain("took too long");
    });
  });
});
