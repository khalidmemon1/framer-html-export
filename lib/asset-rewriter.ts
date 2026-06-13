import * as cheerio from "cheerio";
import * as path from "path";
import { ASSET_TYPE_MAP } from "./constants";
import type { AssetType } from "@/types";

/**
 * Context for asset URL rewriting operations.
 */
export interface RewriteContext {
  /** The base URL of the original site (e.g., "https://example.framer.app") */
  baseUrl: string;
  /** The current file path relative to the output root (e.g., "index.html" or "about.html") */
  currentFilePath: string;
  /** The root asset directory name (e.g., "assets") */
  assetDirectory: string;
}

/**
 * Result of an asset rewriting operation.
 */
export interface RewriteResult {
  /** The rewritten content with local paths */
  content: string;
  /** Map of original URLs to their new local paths */
  rewrittenUrls: Map<string, string>;
}

/** Subdirectory names for each asset type */
const ASSET_SUBDIRECTORIES: Record<AssetType, string> = {
  image: "images",
  css: "css",
  js: "js",
  font: "fonts",
  video: "videos",
  other: "other",
};

/**
 * Determines the asset type from a URL based on its file extension.
 */
function getAssetTypeFromUrl(url: string): AssetType {
  try {
    const pathname = new URL(url, "https://placeholder.com").pathname;
    const ext = path.extname(pathname).toLowerCase();
    return ASSET_TYPE_MAP[ext] || "other";
  } catch {
    return "other";
  }
}

/**
 * Extracts the filename from a URL, preserving the original filename.
 */
function getFilenameFromUrl(url: string): string {
  try {
    const pathname = new URL(url, "https://placeholder.com").pathname;
    const filename = path.basename(pathname);
    // If no valid filename, generate one from the URL
    if (!filename || filename === "/" || filename === "") {
      return "asset_" + hashString(url);
    }
    return filename;
  } catch {
    return "asset_" + hashString(url);
  }
}

/**
 * Simple string hash for generating unique filenames.
 */
function hashString(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash + char) | 0;
  }
  return Math.abs(hash).toString(36);
}

/**
 * Generates the local path for an asset based on its type.
 */
function generateLocalPath(
  url: string,
  context: RewriteContext
): string | null {
  // Only rewrite absolute URLs (http/https)
  if (!url.startsWith("http://") && !url.startsWith("https://")) {
    return null;
  }

  const assetType = getAssetTypeFromUrl(url);
  const subdirectory = ASSET_SUBDIRECTORIES[assetType];
  const filename = getFilenameFromUrl(url);

  // Build the local path: assetDirectory/subdirectory/filename
  const localAssetPath = `${context.assetDirectory}/${subdirectory}/${filename}`;

  // Calculate relative path from the current file to the asset
  const currentDir = path.dirname(context.currentFilePath);
  let relativePath = path.relative(currentDir, localAssetPath);

  // Normalize to forward slashes for web compatibility
  relativePath = relativePath.replace(/\\/g, "/");

  // Ensure it starts with ./ for clarity
  if (!relativePath.startsWith("../") && !relativePath.startsWith("./")) {
    relativePath = "./" + relativePath;
  }

  return relativePath;
}

/**
 * Checks if a URL should be rewritten (is an absolute external URL).
 */
function shouldRewriteUrl(url: string): boolean {
  if (!url || url.trim() === "") return false;
  // Only rewrite absolute http/https URLs
  return url.startsWith("http://") || url.startsWith("https://");
}

/**
 * Rewrites asset URLs in HTML content to relative local paths.
 *
 * Processes the following attributes: src, href, srcset, poster, data-src
 */
export function rewriteHtmlAssets(
  html: string,
  context: RewriteContext
): RewriteResult {
  const $ = cheerio.load(html);
  const rewrittenUrls = new Map<string, string>();

  // Attributes to rewrite
  const simpleAttributes = ["src", "href", "poster", "data-src"];

  // Process simple attributes (src, href, poster, data-src)
  for (const attr of simpleAttributes) {
    $(`[${attr}]`).each((_, el) => {
      const originalUrl = $(el).attr(attr);
      if (!originalUrl || !shouldRewriteUrl(originalUrl)) return;

      // Skip href attributes on anchor tags that link to pages (not assets)
      if (attr === "href") {
        const tagName = (el as { tagName?: string }).tagName?.toLowerCase();
        if (tagName === "a") return; // Don't rewrite navigation links
      }

      const localPath = generateLocalPath(originalUrl, context);
      if (localPath) {
        $(el).attr(attr, localPath);
        rewrittenUrls.set(originalUrl, localPath);
      }
    });
  }

  // Process srcset attributes (comma-separated list of URLs with optional descriptors)
  $("[srcset]").each((_, el) => {
    const srcset = $(el).attr("srcset");
    if (!srcset) return;

    const rewrittenSrcset = srcset
      .split(",")
      .map((entry) => {
        const parts = entry.trim().split(/\s+/);
        const url = parts[0];
        const descriptor = parts.slice(1).join(" ");

        if (shouldRewriteUrl(url)) {
          const localPath = generateLocalPath(url, context);
          if (localPath) {
            rewrittenUrls.set(url, localPath);
            return descriptor ? `${localPath} ${descriptor}` : localPath;
          }
        }
        return entry.trim();
      })
      .join(", ");

    $(el).attr("srcset", rewrittenSrcset);
  });

  return {
    content: $.html(),
    rewrittenUrls,
  };
}

/**
 * Rewrites asset URLs in CSS content to relative local paths.
 *
 * Processes: url() values, @import statements, @font-face src
 */
export function rewriteCssAssets(
  css: string,
  context: RewriteContext
): RewriteResult {
  const rewrittenUrls = new Map<string, string>();
  let rewrittenCss = css;

  // Pattern for url() values - matches url("..."), url('...'), and url(...)
  const urlPattern = /url\(\s*(['"]?)([^'")\s]+)\1\s*\)/g;

  rewrittenCss = rewrittenCss.replace(urlPattern, (match, quote, url) => {
    if (shouldRewriteUrl(url)) {
      const localPath = generateLocalPath(url, context);
      if (localPath) {
        rewrittenUrls.set(url, localPath);
        return `url(${quote}${localPath}${quote})`;
      }
    }
    return match;
  });

  // Pattern for @import with url()
  const importUrlPattern =
    /@import\s+url\(\s*(['"]?)([^'")\s]+)\1\s*\)/g;

  rewrittenCss = rewrittenCss.replace(
    importUrlPattern,
    (match, quote, url) => {
      if (shouldRewriteUrl(url)) {
        const localPath = generateLocalPath(url, context);
        if (localPath) {
          rewrittenUrls.set(url, localPath);
          return `@import url(${quote}${localPath}${quote})`;
        }
      }
      return match;
    }
  );

  // Pattern for @import with bare string (no url())
  const importStringPattern = /@import\s+(['"])([^'"]+)\1/g;

  rewrittenCss = rewrittenCss.replace(
    importStringPattern,
    (match, quote, url) => {
      if (shouldRewriteUrl(url)) {
        const localPath = generateLocalPath(url, context);
        if (localPath) {
          rewrittenUrls.set(url, localPath);
          return `@import ${quote}${localPath}${quote}`;
        }
      }
      return match;
    }
  );

  return {
    content: rewrittenCss,
    rewrittenUrls,
  };
}
