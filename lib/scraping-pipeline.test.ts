import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  getEnvironmentTimeout,
  getAssetType,
  generateLocalPath,
  extractAssetUrls,
  extractUrlsFromCss,
  resolveUrl,
  discoverInternalLinks,
  downloadAssetsWithConcurrency,
  isContentIncomplete,
  scrapePage,
  type ScrapingOptions,
} from "./scraping-pipeline";
import * as cheerio from "cheerio";
import { TIMEOUTS } from "./constants";

describe("getEnvironmentTimeout", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("returns production timeout when NODE_ENV is production", () => {
    process.env.NODE_ENV = "production";
    expect(getEnvironmentTimeout()).toBe(TIMEOUTS.production);
  });

  it("returns production timeout when VERCEL env var is set", () => {
    process.env.NODE_ENV = "development";
    process.env.VERCEL = "1";
    expect(getEnvironmentTimeout()).toBe(TIMEOUTS.production);
  });

  it("returns development timeout when not in production", () => {
    process.env.NODE_ENV = "development";
    delete process.env.VERCEL;
    expect(getEnvironmentTimeout()).toBe(TIMEOUTS.development);
  });
});

describe("getAssetType", () => {
  it("identifies CSS files", () => {
    expect(getAssetType("https://example.com/styles.css")).toBe("css");
  });

  it("identifies JavaScript files", () => {
    expect(getAssetType("https://example.com/app.js")).toBe("js");
    expect(getAssetType("https://example.com/module.mjs")).toBe("js");
  });

  it("identifies image files", () => {
    expect(getAssetType("https://example.com/hero.png")).toBe("image");
    expect(getAssetType("https://example.com/photo.jpg")).toBe("image");
    expect(getAssetType("https://example.com/icon.svg")).toBe("image");
    expect(getAssetType("https://example.com/bg.webp")).toBe("image");
  });

  it("identifies font files", () => {
    expect(getAssetType("https://example.com/inter.woff2")).toBe("font");
    expect(getAssetType("https://example.com/font.ttf")).toBe("font");
  });

  it("identifies video files", () => {
    expect(getAssetType("https://example.com/bg.mp4")).toBe("video");
    expect(getAssetType("https://example.com/clip.webm")).toBe("video");
  });

  it("returns 'other' for unknown extensions", () => {
    expect(getAssetType("https://example.com/file.xyz")).toBe("other");
  });

  it("returns 'other' for URLs without extensions", () => {
    expect(getAssetType("https://example.com/api/data")).toBe("other");
  });
});

describe("generateLocalPath", () => {
  it("generates correct path for CSS assets", () => {
    expect(generateLocalPath("https://cdn.com/styles.css", "css")).toBe(
      "assets/css/styles.css"
    );
  });

  it("generates correct path for image assets", () => {
    expect(generateLocalPath("https://cdn.com/images/hero.png", "image")).toBe(
      "assets/images/hero.png"
    );
  });

  it("generates correct path for font assets", () => {
    expect(generateLocalPath("https://fonts.com/inter.woff2", "font")).toBe(
      "assets/fonts/inter.woff2"
    );
  });

  it("generates correct path for JS assets", () => {
    expect(generateLocalPath("https://cdn.com/app.js", "js")).toBe(
      "assets/js/app.js"
    );
  });

  it("generates correct path for video assets", () => {
    expect(generateLocalPath("https://cdn.com/bg.mp4", "video")).toBe(
      "assets/videos/bg.mp4"
    );
  });
});

describe("resolveUrl", () => {
  it("resolves relative URLs against base", () => {
    expect(resolveUrl("/styles.css", "https://example.com/page")).toBe(
      "https://example.com/styles.css"
    );
  });

  it("returns absolute URLs unchanged", () => {
    expect(
      resolveUrl("https://cdn.com/file.js", "https://example.com")
    ).toBe("https://cdn.com/file.js");
  });

  it("resolves relative paths", () => {
    expect(resolveUrl("./img/hero.png", "https://example.com/page/")).toBe(
      "https://example.com/page/img/hero.png"
    );
  });
});

describe("extractAssetUrls", () => {
  it("extracts CSS stylesheet URLs", () => {
    const html = `<html><head><link rel="stylesheet" href="https://cdn.com/styles.css"></head><body></body></html>`;
    const $ = cheerio.load(html);
    const urls = extractAssetUrls($, "https://example.com");
    expect(urls).toContain("https://cdn.com/styles.css");
  });

  it("extracts script src URLs", () => {
    const html = `<html><head><script src="https://cdn.com/app.js"></script></head><body></body></html>`;
    const $ = cheerio.load(html);
    const urls = extractAssetUrls($, "https://example.com");
    expect(urls).toContain("https://cdn.com/app.js");
  });

  it("extracts image src URLs", () => {
    const html = `<html><body><img src="https://cdn.com/hero.png"></body></html>`;
    const $ = cheerio.load(html);
    const urls = extractAssetUrls($, "https://example.com");
    expect(urls).toContain("https://cdn.com/hero.png");
  });

  it("extracts srcset URLs", () => {
    const html = `<html><body><img srcset="https://cdn.com/small.jpg 300w, https://cdn.com/large.jpg 800w"></body></html>`;
    const $ = cheerio.load(html);
    const urls = extractAssetUrls($, "https://example.com");
    expect(urls).toContain("https://cdn.com/small.jpg");
    expect(urls).toContain("https://cdn.com/large.jpg");
  });

  it("extracts video src and poster URLs", () => {
    const html = `<html><body><video src="https://cdn.com/bg.mp4" poster="https://cdn.com/poster.jpg"></video></body></html>`;
    const $ = cheerio.load(html);
    const urls = extractAssetUrls($, "https://example.com");
    expect(urls).toContain("https://cdn.com/bg.mp4");
    expect(urls).toContain("https://cdn.com/poster.jpg");
  });

  it("extracts data-src URLs", () => {
    const html = `<html><body><img data-src="https://cdn.com/lazy.png"></body></html>`;
    const $ = cheerio.load(html);
    const urls = extractAssetUrls($, "https://example.com");
    expect(urls).toContain("https://cdn.com/lazy.png");
  });

  it("extracts font URLs from inline styles", () => {
    const html = `<html><head><style>@font-face { src: url('https://fonts.com/inter.woff2'); }</style></head><body></body></html>`;
    const $ = cheerio.load(html);
    const urls = extractAssetUrls($, "https://example.com");
    expect(urls).toContain("https://fonts.com/inter.woff2");
  });

  it("resolves relative URLs against base", () => {
    const html = `<html><head><link rel="stylesheet" href="/css/main.css"></head><body></body></html>`;
    const $ = cheerio.load(html);
    const urls = extractAssetUrls($, "https://example.com");
    expect(urls).toContain("https://example.com/css/main.css");
  });

  it("filters out data URIs", () => {
    const html = `<html><body><img src="data:image/png;base64,abc123"></body></html>`;
    const $ = cheerio.load(html);
    const urls = extractAssetUrls($, "https://example.com");
    expect(urls).toHaveLength(0);
  });

  it("deduplicates URLs", () => {
    const html = `<html><body><img src="https://cdn.com/img.png"><img src="https://cdn.com/img.png"></body></html>`;
    const $ = cheerio.load(html);
    const urls = extractAssetUrls($, "https://example.com");
    const imgUrls = urls.filter((u) => u === "https://cdn.com/img.png");
    expect(imgUrls).toHaveLength(1);
  });
});

describe("extractUrlsFromCss", () => {
  it("extracts url() values", () => {
    const css = `body { background: url('https://cdn.com/bg.png'); }`;
    const urls = extractUrlsFromCss(css, "https://example.com");
    expect(urls).toContain("https://cdn.com/bg.png");
  });

  it("extracts @import URLs", () => {
    const css = `@import 'https://cdn.com/reset.css';`;
    const urls = extractUrlsFromCss(css, "https://example.com");
    expect(urls).toContain("https://cdn.com/reset.css");
  });

  it("resolves relative CSS URLs", () => {
    const css = `body { background: url('../images/bg.png'); }`;
    const urls = extractUrlsFromCss(css, "https://example.com/css/main.css");
    expect(urls).toContain("https://example.com/images/bg.png");
  });

  it("skips data URIs in CSS", () => {
    const css = `body { background: url('data:image/svg+xml;base64,abc'); }`;
    const urls = extractUrlsFromCss(css, "https://example.com");
    expect(urls).toHaveLength(0);
  });
});

describe("discoverInternalLinks", () => {
  it("discovers same-domain links", () => {
    const html = `<html><body><a href="https://example.com/about">About</a></body></html>`;
    const $ = cheerio.load(html);
    const links = discoverInternalLinks($, "https://example.com");
    expect(links).toContain("https://example.com/about");
  });

  it("resolves relative links", () => {
    const html = `<html><body><a href="/contact">Contact</a></body></html>`;
    const $ = cheerio.load(html);
    const links = discoverInternalLinks($, "https://example.com");
    expect(links).toContain("https://example.com/contact");
  });

  it("excludes external domain links", () => {
    const html = `<html><body><a href="https://other.com/page">External</a></body></html>`;
    const $ = cheerio.load(html);
    const links = discoverInternalLinks($, "https://example.com");
    expect(links).not.toContain("https://other.com/page");
    expect(links).toHaveLength(0);
  });

  it("excludes the current page URL", () => {
    const html = `<html><body><a href="https://example.com/">Home</a></body></html>`;
    const $ = cheerio.load(html);
    const links = discoverInternalLinks($, "https://example.com/");
    expect(links).toHaveLength(0);
  });

  it("removes hash fragments from discovered links", () => {
    const html = `<html><body><a href="https://example.com/page#section">Section</a></body></html>`;
    const $ = cheerio.load(html);
    const links = discoverInternalLinks($, "https://example.com");
    expect(links).toContain("https://example.com/page");
    // Should not contain the hash version
    expect(links.some((l) => l.includes("#"))).toBe(false);
  });

  it("deduplicates links", () => {
    const html = `<html><body>
      <a href="/about">About</a>
      <a href="/about">About Again</a>
    </body></html>`;
    const $ = cheerio.load(html);
    const links = discoverInternalLinks($, "https://example.com");
    expect(links.filter((l) => l.includes("about"))).toHaveLength(1);
  });
});

describe("isContentIncomplete", () => {
  it("returns true for empty HTML", () => {
    expect(isContentIncomplete("")).toBe(true);
  });

  it("returns true for very short HTML", () => {
    expect(isContentIncomplete("<html><body></body></html>")).toBe(true);
  });

  it("returns true for HTML with no meaningful structure", () => {
    const html = "<html><body>" + "x".repeat(100) + "</body></html>";
    expect(isContentIncomplete(html)).toBe(true);
  });

  it("returns false for HTML with meaningful content and structure", () => {
    const html = `<html><body>
      <header><h1>Welcome to my site</h1></header>
      <main>
        <section><p>${"This is meaningful content. ".repeat(10)}</p></section>
        <div><p>More content here with details about the page.</p></div>
      </main>
    </body></html>`;
    expect(isContentIncomplete(html)).toBe(false);
  });
});

describe("downloadAssetsWithConcurrency", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("downloads assets and returns results", async () => {
    const mockResponse = {
      ok: true,
      arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
    };
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue(mockResponse);

    const urls = ["https://cdn.com/style.css", "https://cdn.com/app.js"];
    const assets = await downloadAssetsWithConcurrency(urls, 5000);

    expect(assets).toHaveLength(2);
    expect(assets[0].originalUrl).toBe("https://cdn.com/style.css");
    expect(assets[0].type).toBe("css");
    expect(assets[1].originalUrl).toBe("https://cdn.com/app.js");
    expect(assets[1].type).toBe("js");
  });

  it("skips assets that fail to download", async () => {
    (global.fetch as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)) })
      .mockResolvedValueOnce({ ok: false, status: 404 });

    const urls = ["https://cdn.com/good.css", "https://cdn.com/missing.js"];
    const assets = await downloadAssetsWithConcurrency(urls, 5000);

    expect(assets).toHaveLength(1);
    expect(assets[0].originalUrl).toBe("https://cdn.com/good.css");
  });

  it("respects concurrency limit", async () => {
    let concurrentCalls = 0;
    let maxConcurrent = 0;

    (global.fetch as ReturnType<typeof vi.fn>).mockImplementation(async () => {
      concurrentCalls++;
      maxConcurrent = Math.max(maxConcurrent, concurrentCalls);
      await new Promise((r) => setTimeout(r, 10));
      concurrentCalls--;
      return { ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)) };
    });

    const urls = Array.from({ length: 10 }, (_, i) => `https://cdn.com/file${i}.css`);
    await downloadAssetsWithConcurrency(urls, 5000, 3);

    expect(maxConcurrent).toBeLessThanOrEqual(3);
  });
});

describe("scrapePage", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("fetches HTML and extracts assets in single-page mode", async () => {
    const mockHtml = `<html><head>
      <link rel="stylesheet" href="https://cdn.com/styles.css">
    </head><body>
      <div><section><p>${"Content here. ".repeat(20)}</p></section></div>
      <img src="https://cdn.com/hero.png">
    </body></html>`;

    (global.fetch as ReturnType<typeof vi.fn>).mockImplementation(async (url: string) => {
      if (url === "https://mysite.framer.app") {
        return { ok: true, text: () => Promise.resolve(mockHtml) };
      }
      // Asset downloads
      return { ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) };
    });

    const options: ScrapingOptions = {
      url: "https://mysite.framer.app",
      mode: "single",
      timeout: 10000,
      useFallback: false,
    };

    const result = await scrapePage(options);

    expect(result.url).toBe("https://mysite.framer.app");
    expect(result.html).toBe(mockHtml);
    expect(result.assets.length).toBeGreaterThan(0);
  });

  it("discovers internal links in multi-page mode", async () => {
    const mainHtml = `<html><head></head><body>
      <div><section><p>${"Main page content. ".repeat(20)}</p></section></div>
      <a href="/about">About</a>
      <a href="https://external.com">External</a>
    </body></html>`;

    const aboutHtml = `<html><head></head><body>
      <div><section><p>${"About page content. ".repeat(20)}</p></section></div>
    </body></html>`;

    (global.fetch as ReturnType<typeof vi.fn>).mockImplementation(async (url: string) => {
      if (typeof url === "string" && url.includes("about")) {
        return { ok: true, text: () => Promise.resolve(aboutHtml) };
      }
      if (typeof url === "string" && url.includes("framer.app")) {
        return { ok: true, text: () => Promise.resolve(mainHtml) };
      }
      return { ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)) };
    });

    const options: ScrapingOptions = {
      url: "https://mysite.framer.app",
      mode: "multi",
      timeout: 10000,
      useFallback: false,
    };

    const result = await scrapePage(options);
    expect(result.url).toBe("https://mysite.framer.app");
    expect(result.html).toContain("Main page content");
  });

  it("throws error when fetch fails", async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: false,
      status: 404,
      statusText: "Not Found",
    });

    const options: ScrapingOptions = {
      url: "https://mysite.framer.app",
      mode: "single",
      timeout: 10000,
      useFallback: false,
    };

    await expect(scrapePage(options)).rejects.toThrow("Failed to fetch");
  });
});
