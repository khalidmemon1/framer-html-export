import type { AssetType } from "@/types";

// Framer domain patterns for URL validation
export const FRAMER_DOMAINS: RegExp[] = [
  /^[\w-]+\.framer\.app$/,
  /^[\w-]+\.framer\.website$/,
];

// Badge selectors to remove from exported HTML
export const FRAMER_BADGE_SELECTORS: string[] = [
  "[data-framer-badge]",
  ".framer-badge",
  'a[href*="framer.com/badge"]',
  "#__framer-badge-container",
];

// Telemetry patterns to remove from exported HTML
export const FRAMER_TELEMETRY_PATTERNS: RegExp[] = [
  /framer\.com\/analytics/,
  /events\.framer\.com/,
  /frameranalytics/,
  /__framer-/,
];

// Asset type mappings: file extension -> AssetType
export const ASSET_TYPE_MAP: Record<string, AssetType> = {
  // CSS
  ".css": "css",
  // JavaScript
  ".js": "js",
  ".mjs": "js",
  // Images
  ".png": "image",
  ".jpg": "image",
  ".jpeg": "image",
  ".gif": "image",
  ".svg": "image",
  ".webp": "image",
  ".avif": "image",
  ".ico": "image",
  // Fonts
  ".woff": "font",
  ".woff2": "font",
  ".ttf": "font",
  ".otf": "font",
  ".eot": "font",
  // Videos
  ".mp4": "video",
  ".webm": "video",
  ".ogg": "video",
  ".mov": "video",
};

// Timeout constants (in milliseconds)
export const TIMEOUTS = {
  /** Production serverless function timeout */
  production: 10_000,
  /** Local development timeout (5 minutes, effectively unlimited) */
  development: 300_000,
} as const;

// Concurrent asset download limit
export const MAX_CONCURRENT_DOWNLOADS = 5;

// Session expiry time (5 minutes)
export const SESSION_TTL_MS = 5 * 60 * 1000;
