import * as cheerio from "cheerio";
import type { CleaningResult } from "@/types";
import {
  FRAMER_BADGE_SELECTORS,
  FRAMER_TELEMETRY_PATTERNS,
} from "./constants";

/**
 * Removes Framer watermark badges, telemetry scripts, and associated styles
 * from exported HTML while preserving all user-authored content.
 */
export function removeWatermarks(html: string): CleaningResult {
  const $ = cheerio.load(html);
  let removedElements = 0;
  let removedScripts = 0;

  // 1. Remove elements matching Framer badge selectors
  for (const selector of FRAMER_BADGE_SELECTORS) {
    const matched = $(selector);
    removedElements += matched.length;
    matched.remove();
  }

  // 2. Remove <script> tags with src matching Framer telemetry URL patterns
  $("script[src]").each((_, el) => {
    const src = $(el).attr("src") || "";
    for (const pattern of FRAMER_TELEMETRY_PATTERNS) {
      if (pattern.test(src)) {
        $(el).remove();
        removedScripts++;
        break;
      }
    }
  });

  // 3. Remove inline scripts containing Framer tracking code patterns
  $("script:not([src])").each((_, el) => {
    const content = $(el).html() || "";
    for (const pattern of FRAMER_TELEMETRY_PATTERNS) {
      if (pattern.test(content)) {
        $(el).remove();
        removedScripts++;
        break;
      }
    }
  });

  // 4. Remove associated <style> blocks for badge elements
  $("style").each((_, el) => {
    const content = $(el).html() || "";
    // Check if the style block references Framer badge selectors
    const referencesFramerBadge =
      content.includes("framer-badge") ||
      content.includes("__framer-badge-container") ||
      content.includes("data-framer-badge");
    if (referencesFramerBadge) {
      $(el).remove();
      removedElements++;
    }
  });

  return {
    html: $.html(),
    removedElements,
    removedScripts,
  };
}
