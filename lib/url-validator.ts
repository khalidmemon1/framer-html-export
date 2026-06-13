import { FRAMER_DOMAINS } from "@/lib/constants";
import type { ValidationResult } from "@/types";

/**
 * Validates that a URL points to a published Framer site.
 *
 * Checks:
 * 1. URL is a valid HTTPS URL
 * 2. Domain matches known Framer patterns (*.framer.app, *.framer.website)
 * 3. For custom domains, attempts a HEAD request and checks for Framer meta tags
 */
export async function validateUrl(url: string): Promise<ValidationResult> {
  // Trim whitespace
  const trimmed = url.trim();

  if (!trimmed) {
    return {
      isValid: false,
      error: "Please enter a URL. The input cannot be empty.",
    };
  }

  // Parse and validate URL format
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      isValid: false,
      error:
        "Please enter a valid URL starting with https:// (e.g., https://mysite.framer.app)",
    };
  }

  // Must be HTTPS
  if (parsed.protocol !== "https:") {
    return {
      isValid: false,
      error:
        "Only HTTPS URLs are supported. Please use a URL starting with https://",
    };
  }

  // Normalize: remove trailing slash, lowercase hostname
  const normalizedUrl = `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}` || parsed.origin;

  // Check against known Framer domain patterns
  const hostname = parsed.hostname;
  const isKnownFramerDomain = FRAMER_DOMAINS.some((pattern) =>
    pattern.test(hostname)
  );

  if (isKnownFramerDomain) {
    return {
      isValid: true,
      normalizedUrl,
    };
  }

  // For custom domains, attempt HEAD request to check for Framer meta tags
  try {
    const response = await fetch(normalizedUrl || parsed.origin, {
      method: "HEAD",
      redirect: "follow",
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      return {
        isValid: false,
        error: `Unable to reach this site (HTTP ${response.status}). Please verify the URL is correct and the site is published.`,
      };
    }

    // HEAD request succeeded but we need to check for Framer meta tags
    // Perform a GET request to inspect the HTML content
    const getResponse = await fetch(normalizedUrl || parsed.origin, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(10000),
    });

    if (!getResponse.ok) {
      return {
        isValid: false,
        error: `Unable to reach this site (HTTP ${getResponse.status}). Please verify the URL is correct and the site is published.`,
      };
    }

    const html = await getResponse.text();

    // Check for Framer meta tag: <meta name="generator" content="Framer">
    const hasFramerMeta = /<meta[^>]*name=["']generator["'][^>]*content=["']Framer["'][^>]*>/i.test(html) ||
      /<meta[^>]*content=["']Framer["'][^>]*name=["']generator["'][^>]*>/i.test(html);

    if (hasFramerMeta) {
      return {
        isValid: true,
        normalizedUrl,
      };
    }

    return {
      isValid: false,
      error:
        "This doesn't appear to be a Framer site. No Framer meta tags were detected on this page.",
    };
  } catch (error: unknown) {
    if (error instanceof Error && error.name === "TimeoutError") {
      return {
        isValid: false,
        error:
          "The site took too long to respond. Please verify the URL is correct and the site is online.",
      };
    }

    return {
      isValid: false,
      error:
        "Unable to reach this site. It may be private, offline, or the URL may be incorrect.",
    };
  }
}
