import * as cheerio from "cheerio";
import type { Asset, AssetType, ExportMode, ScrapedPage } from "@/types";
import { ASSET_TYPE_MAP, MAX_CONCURRENT_DOWNLOADS, TIMEOUTS } from "./constants";

/**
 * Options for the scraping pipeline.
 */
export interface ScrapingOptions {
  url: string;
  mode: ExportMode;
  timeout: number;
  useFallback: boolean;
  downloadAssets?: boolean;
}

/**
 * Detects the current environment and returns the appropriate timeout.
 */
export function getEnvironmentTimeout(): number {
  const isProduction =
    process.env.NODE_ENV === "production" || !!process.env.VERCEL;
  return isProduction ? TIMEOUTS.production : TIMEOUTS.development;
}

/**
 * Determines the asset type from a URL based on file extension.
 */
export function getAssetType(url: string): AssetType {
  try {
    const pathname = new URL(url, "https://placeholder.com").pathname;
    const ext = pathname.match(/\.[a-z0-9]+$/i)?.[0]?.toLowerCase();
    if (ext && ext in ASSET_TYPE_MAP) {
      return ASSET_TYPE_MAP[ext];
    }
  } catch {
    // If URL parsing fails, return "other"
  }
  return "other";
}

/**
 * Generates a local file path for an asset based on its type and URL.
 */
export function generateLocalPath(originalUrl: string, type: AssetType): string {
  try {
    const urlObj = new URL(originalUrl, "https://placeholder.com");
    const pathname = urlObj.pathname;
    // Get the filename from the URL path
    const filename = pathname.split("/").pop() || "asset";
    const dirMap: Record<AssetType, string> = {
      css: "assets/css",
      js: "assets/js",
      image: "assets/images",
      font: "assets/fonts",
      video: "assets/videos",
      other: "assets/other",
    };
    return `${dirMap[type]}/${filename}`;
  } catch {
    return `assets/other/asset`;
  }
}

/**
 * Extracts all asset URLs from parsed HTML.
 * Looks for images, CSS, JS, fonts, videos in various HTML attributes.
 */
export function extractAssetUrls(
  $: cheerio.CheerioAPI,
  baseUrl: string
): string[] {
  const urls = new Set<string>();

  // CSS stylesheets
  $('link[rel="stylesheet"]').each((_, el) => {
    const href = $(el).attr("href");
    if (href) urls.add(resolveUrl(href, baseUrl));
  });

  // Scripts
  $("script[src]").each((_, el) => {
    const src = $(el).attr("src");
    if (src) urls.add(resolveUrl(src, baseUrl));
  });

  // Images
  $("img[src]").each((_, el) => {
    const src = $(el).attr("src");
    if (src) urls.add(resolveUrl(src, baseUrl));
  });

  // Srcset images
  $("[srcset]").each((_, el) => {
    const srcset = $(el).attr("srcset");
    if (srcset) {
      const entries = srcset.split(",").map((s) => s.trim().split(/\s+/)[0]);
      for (const entry of entries) {
        if (entry) urls.add(resolveUrl(entry, baseUrl));
      }
    }
  });

  // Video sources
  $("video[src], video source[src]").each((_, el) => {
    const src = $(el).attr("src");
    if (src) urls.add(resolveUrl(src, baseUrl));
  });

  // Video poster
  $("video[poster]").each((_, el) => {
    const poster = $(el).attr("poster");
    if (poster) urls.add(resolveUrl(poster, baseUrl));
  });

  // Preloaded assets (fonts, images, etc.)
  $("link[rel='preload']").each((_, el) => {
    const href = $(el).attr("href");
    if (href) urls.add(resolveUrl(href, baseUrl));
  });

  // Favicon and icons
  $('link[rel="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]').each(
    (_, el) => {
      const href = $(el).attr("href");
      if (href) urls.add(resolveUrl(href, baseUrl));
    }
  );

  // data-src attributes (lazy-loaded images)
  $("[data-src]").each((_, el) => {
    const dataSrc = $(el).attr("data-src");
    if (dataSrc) urls.add(resolveUrl(dataSrc, baseUrl));
  });

  // Extract font URLs from inline styles and style tags
  $("style").each((_, el) => {
    const cssText = $(el).text();
    const cssUrls = extractUrlsFromCss(cssText, baseUrl);
    for (const url of cssUrls) {
      urls.add(url);
    }
  });

  // Filter out data URIs and empty strings
  const filtered = new Set<string>();
  for (const url of urls) {
    if (url && !url.startsWith("data:") && url.startsWith("http")) {
      filtered.add(url);
    }
  }

  return Array.from(filtered);
}

/**
 * Extracts URLs from CSS content (url() values, @import statements).
 */
export function extractUrlsFromCss(css: string, baseUrl: string): string[] {
  const urls: string[] = [];

  // Match url() values
  const urlRegex = /url\(\s*['"]?([^'")]+)['"]?\s*\)/g;
  let match: RegExpExecArray | null;
  while ((match = urlRegex.exec(css)) !== null) {
    const url = match[1];
    if (url && !url.startsWith("data:")) {
      urls.push(resolveUrl(url, baseUrl));
    }
  }

  // Match @import statements
  const importRegex = /@import\s+['"]([^'"]+)['"]/g;
  while ((match = importRegex.exec(css)) !== null) {
    const url = match[1];
    if (url) {
      urls.push(resolveUrl(url, baseUrl));
    }
  }

  return urls;
}

/**
 * Resolves a potentially relative URL against a base URL.
 */
export function resolveUrl(url: string, baseUrl: string): string {
  try {
    return new URL(url, baseUrl).href;
  } catch {
    return url;
  }
}

/**
 * Discovers internal links on a page for multi-page mode.
 * Only returns links within the same domain.
 */
export function discoverInternalLinks(
  $: cheerio.CheerioAPI,
  baseUrl: string
): string[] {
  const baseUrlObj = new URL(baseUrl);
  const baseDomain = baseUrlObj.hostname;
  const links = new Set<string>();

  $("a[href]").each((_, el) => {
    const href = $(el).attr("href");
    if (!href) return;

    try {
      const resolved = new URL(href, baseUrl);
      // Only include same-domain links
      if (resolved.hostname === baseDomain) {
        // Normalize: remove hash, trailing slash variations
        resolved.hash = "";
        const normalized = resolved.href.replace(/\/$/, "");
        // Don't include the current page
        const currentNormalized = baseUrl.replace(/\/$/, "");
        if (normalized !== currentNormalized) {
          links.add(normalized);
        }
      }
    } catch {
      // Skip invalid URLs
    }
  });

  return Array.from(links);
}

/**
 * Downloads a single asset and returns an Asset object.
 */
async function downloadAsset(
  url: string,
  timeout: number
): Promise<Asset | null> {
  try {
    const controller = new AbortController();
    const timeoutId =
      timeout > 0 ? setTimeout(() => controller.abort(), timeout) : undefined;

    const response = await fetch(url, { signal: controller.signal });

    if (timeoutId) clearTimeout(timeoutId);

    if (!response.ok) return null;

    const arrayBuffer = await response.arrayBuffer();
    const content = Buffer.from(arrayBuffer);
    const type = getAssetType(url);
    const localPath = generateLocalPath(url, type);

    return {
      originalUrl: url,
      type,
      content,
      localPath,
    };
  } catch {
    // Asset download failed — skip it
    return null;
  }
}

/**
 * Downloads multiple assets in parallel with a concurrency limit.
 */
export async function downloadAssetsWithConcurrency(
  urls: string[],
  timeout: number,
  concurrency: number = MAX_CONCURRENT_DOWNLOADS
): Promise<Asset[]> {
  const assets: Asset[] = [];
  const queue = [...urls];

  // Process in batches of `concurrency`
  while (queue.length > 0) {
    const batch = queue.splice(0, concurrency);
    const results = await Promise.all(
      batch.map((url) => downloadAsset(url, timeout))
    );
    for (const result of results) {
      if (result) {
        assets.push(result);
      }
    }
  }

  return assets;
}

/**
 * Checks if the fetched HTML content appears incomplete
 * (e.g., missing body content, very short, or no meaningful elements).
 */
export function isContentIncomplete(html: string): boolean {
  if (!html || html.trim().length < 100) return true;

  const $ = cheerio.load(html);
  const bodyContent = $("body").text().trim();

  // If body has very little text content, it might be JS-rendered
  if (bodyContent.length < 50) return true;

  // If there's no meaningful HTML structure
  const hasStructure =
    $("div, section, main, article, header, footer").length > 0;
  if (!hasStructure) return true;

  return false;
}

/**
 * Headless browser fallback stub for local development.
 * In production, this is not used. Locally, it would use Playwright
 * to render JS-heavy pages.
 */
async function fetchWithHeadlessBrowser(
  url: string,
  _timeout: number
): Promise<string> {
  // Stub: In a full implementation, this would use Playwright
  // to launch a browser, navigate to the URL, wait for content,
  // and return the rendered HTML.
  //
  // Example implementation (requires playwright installed):
  // const { chromium } = await import('playwright');
  // const browser = await chromium.launch({ headless: true });
  // const page = await browser.newPage();
  // await page.goto(url, { waitUntil: 'networkidle' });
  // const html = await page.content();
  // await browser.close();
  // return html;

  throw new Error(
    `Headless browser fallback is not available. ` +
      `Install Playwright for local development to render JS-heavy pages. ` +
      `URL: ${url}`
  );
}

/**
 * Extracts a readable page name from a URL path.
 */
function getPageNameFromUrl(url: string): string {
  try {
    const pathname = new URL(url).pathname;
    const segments = pathname.split("/").filter(Boolean);
    if (segments.length === 0) return "Home";
    const last = segments[segments.length - 1];
    return last
      .replace(/[-_]/g, " ")
      .replace(/\//g, "")
      .replace(/\b\w/g, (c) => c.toUpperCase());
  } catch {
    return "Page";
  }
}

/**
 * Converts a page URL to a filename for the ZIP archive.
 */
export function urlToFilename(url: string): string {
  try {
    const pathname = new URL(url).pathname;
    // Remove leading/trailing slashes
    const cleaned = pathname.replace(/^\/+|\/+$/g, "");
    if (!cleaned) return "index.html";
    return cleaned.replace(/\//g, "-") + ".html";
  } catch {
    return "page.html";
  }
}

/**
 * Quick HEAD request to verify a page exists (returns true if 2xx).
 */
async function pageExists(url: string, timeout: number): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);
    const response = await fetch(url, {
      method: "HEAD",
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Discovers all internal pages on a Framer site for multi-page mode preview.
 * Only returns pages that actually exist (successful HTTP response).
 * Does NOT download assets — only fetches the main page HTML to find links.
 */
export async function discoverPages(
  url: string,
  timeout?: number
): Promise<Array<{ url: string; title: string }>> {
  const html = await fetchHtml(url, timeout ?? 10000);
  const $ = cheerio.load(html);
  const mainTitle = $("title").text().trim() || getPageNameFromUrl(url);
  const pages: Array<{ url: string; title: string }> = [
    { url, title: mainTitle },
  ];

  const links = discoverInternalLinks($, url);

  // Verify each link exists (HEAD request in parallel)
  const checkTimeout = Math.min(timeout ?? 10000, 5000);
  const results = await Promise.all(
    links.map((link) =>
      pageExists(link, checkTimeout).then((exists) => ({ link, exists }))
    )
  );

  for (const { link, exists } of results) {
    if (exists) {
      pages.push({ url: link, title: getPageNameFromUrl(link) });
    }
  }

  return pages;
}

/**
 * Fetches the HTML content of a page using native fetch().
 */
export async function fetchHtml(url: string, timeout: number): Promise<string> {
  const controller = new AbortController();
  const timeoutId =
    timeout > 0 ? setTimeout(() => controller.abort(), timeout) : undefined;

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; FramerExport/1.0; +https://framer-html-export.vercel.app)",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
    });

    if (!response.ok) {
      throw new Error(
        `Failed to fetch ${url}: ${response.status} ${response.statusText}`
      );
    }

    return await response.text();
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

/**
 * Main scraping function. Fetches a page, extracts assets,
 * and optionally discovers internal links for multi-page mode.
 */
export async function scrapePage(
  options: ScrapingOptions
): Promise<ScrapedPage> {
  const { url, mode, timeout, useFallback } = options;

  // Step 1: Fetch HTML content
  let html = await fetchHtml(url, timeout);

  // Step 2: Check if content is incomplete and fallback is enabled
  if (isContentIncomplete(html) && useFallback) {
    html = await fetchWithHeadlessBrowser(url, timeout);
  }

  // Step 3: Parse HTML with Cheerio
  const $ = cheerio.load(html);

  let assets: Asset[] = [];

  // Step 4-5: Extract and download assets (only if downloadAssets is enabled)
  if (options.downloadAssets !== false) {
    const assetUrls = extractAssetUrls($, url);
    assets = await downloadAssetsWithConcurrency(assetUrls, timeout);
  }

  let subPages: Array<{ url: string; html: string }> = [];

  // Step 6: For multi-page mode, discover and scrape internal links
  if (mode === "multi") {
    const internalLinks = discoverInternalLinks($, url);
    const visitedUrls = new Set<string>([url.replace(/\/$/, "")]);
    const pagesToScrape = internalLinks.filter(
      (link) => !visitedUrls.has(link.replace(/\/$/, ""))
    );

    // Recursively scrape discovered pages (single level deep to avoid infinite loops)
    for (const pageUrl of pagesToScrape) {
      const normalizedUrl = pageUrl.replace(/\/$/, "");
      if (visitedUrls.has(normalizedUrl)) continue;
      visitedUrls.add(normalizedUrl);

      try {
        const subPage = await scrapePage({
          url: pageUrl,
          mode: "single", // Don't recurse further
          timeout,
          useFallback,
          downloadAssets: options.downloadAssets,
        });

        // Keep sub-page HTML
        subPages.push({ url: subPage.url, html: subPage.html });

        // Merge assets from sub-pages (deduplicate by originalUrl)
        const existingUrls = new Set(assets.map((a) => a.originalUrl));
        for (const asset of subPage.assets) {
          if (!existingUrls.has(asset.originalUrl)) {
            assets.push(asset);
            existingUrls.add(asset.originalUrl);
          }
        }
      } catch {
        // Skip pages that fail to scrape
      }
    }
  }

  return {
    url,
    html,
    assets,
    subPages: subPages.length > 0 ? subPages : undefined,
  };
}
