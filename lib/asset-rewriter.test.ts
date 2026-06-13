import { describe, it, expect } from "vitest";
import {
  rewriteHtmlAssets,
  rewriteCssAssets,
  RewriteContext,
} from "./asset-rewriter";

const defaultContext: RewriteContext = {
  baseUrl: "https://example.framer.app",
  currentFilePath: "index.html",
  assetDirectory: "assets",
};

describe("rewriteHtmlAssets", () => {
  it("rewrites img src attributes with absolute URLs", () => {
    const html = `<html><body><img src="https://framerusercontent.com/images/abc123.png"></body></html>`;
    const result = rewriteHtmlAssets(html, defaultContext);
    expect(result.content).toContain("./assets/images/abc123.png");
    expect(result.content).not.toContain("framerusercontent.com");
    expect(result.rewrittenUrls.size).toBe(1);
    expect(result.rewrittenUrls.get("https://framerusercontent.com/images/abc123.png")).toBe("./assets/images/abc123.png");
  });

  it("rewrites link href attributes for stylesheets", () => {
    const html = `<html><head><link rel="stylesheet" href="https://cdn.example.com/styles/main.css"></head><body></body></html>`;
    const result = rewriteHtmlAssets(html, defaultContext);
    expect(result.content).toContain("./assets/css/main.css");
    expect(result.rewrittenUrls.size).toBe(1);
  });

  it("does not rewrite anchor tag href attributes", () => {
    const html = `<html><body><a href="https://example.com/about">About</a></body></html>`;
    const result = rewriteHtmlAssets(html, defaultContext);
    expect(result.content).toContain("https://example.com/about");
    expect(result.rewrittenUrls.size).toBe(0);
  });

  it("rewrites script src attributes", () => {
    const html = `<html><head><script src="https://cdn.example.com/scripts/app.js"></script></head><body></body></html>`;
    const result = rewriteHtmlAssets(html, defaultContext);
    expect(result.content).toContain("./assets/js/app.js");
    expect(result.rewrittenUrls.size).toBe(1);
  });

  it("rewrites video poster attributes", () => {
    const html = `<html><body><video poster="https://cdn.example.com/thumbs/poster.jpg"></video></body></html>`;
    const result = rewriteHtmlAssets(html, defaultContext);
    expect(result.content).toContain("./assets/images/poster.jpg");
    expect(result.rewrittenUrls.size).toBe(1);
  });

  it("rewrites data-src attributes", () => {
    const html = `<html><body><img data-src="https://cdn.example.com/lazy/image.webp"></body></html>`;
    const result = rewriteHtmlAssets(html, defaultContext);
    expect(result.content).toContain("./assets/images/image.webp");
    expect(result.rewrittenUrls.size).toBe(1);
  });

  it("rewrites srcset attributes with multiple entries", () => {
    const html = `<html><body><img srcset="https://cdn.example.com/img/small.png 300w, https://cdn.example.com/img/large.png 800w"></body></html>`;
    const result = rewriteHtmlAssets(html, defaultContext);
    expect(result.content).toContain("./assets/images/small.png 300w");
    expect(result.content).toContain("./assets/images/large.png 800w");
    expect(result.rewrittenUrls.size).toBe(2);
  });

  it("does not rewrite relative URLs", () => {
    const html = `<html><body><img src="./local/image.png"><link href="/styles.css"></body></html>`;
    const result = rewriteHtmlAssets(html, defaultContext);
    expect(result.content).toContain("./local/image.png");
    expect(result.content).toContain("/styles.css");
    expect(result.rewrittenUrls.size).toBe(0);
  });

  it("does not rewrite data URIs", () => {
    const html = `<html><body><img src="data:image/png;base64,abc123"></body></html>`;
    const result = rewriteHtmlAssets(html, defaultContext);
    expect(result.content).toContain("data:image/png;base64,abc123");
    expect(result.rewrittenUrls.size).toBe(0);
  });

  it("rewrites font file URLs in link tags", () => {
    const html = `<html><head><link rel="preload" as="font" href="https://fonts.gstatic.com/s/inter/v12/font.woff2"></head><body></body></html>`;
    const result = rewriteHtmlAssets(html, defaultContext);
    expect(result.content).toContain("./assets/fonts/font.woff2");
    expect(result.rewrittenUrls.size).toBe(1);
  });

  it("rewrites video src attributes", () => {
    const html = `<html><body><video src="https://cdn.example.com/media/background.mp4"></video></body></html>`;
    const result = rewriteHtmlAssets(html, defaultContext);
    expect(result.content).toContain("./assets/videos/background.mp4");
    expect(result.rewrittenUrls.size).toBe(1);
  });

  it("handles multiple assets in one document", () => {
    const html = `<html><head><link rel="stylesheet" href="https://cdn.example.com/style.css"><script src="https://cdn.example.com/app.js"></script></head><body><img src="https://cdn.example.com/hero.png"></body></html>`;
    const result = rewriteHtmlAssets(html, defaultContext);
    expect(result.content).toContain("./assets/css/style.css");
    expect(result.content).toContain("./assets/js/app.js");
    expect(result.content).toContain("./assets/images/hero.png");
    expect(result.rewrittenUrls.size).toBe(3);
  });

  it("generates correct relative paths for nested file locations", () => {
    const nestedContext: RewriteContext = {
      baseUrl: "https://example.framer.app",
      currentFilePath: "pages/about.html",
      assetDirectory: "assets",
    };
    const html = `<html><body><img src="https://cdn.example.com/photo.png"></body></html>`;
    const result = rewriteHtmlAssets(html, nestedContext);
    expect(result.content).toContain("../assets/images/photo.png");
    expect(result.rewrittenUrls.size).toBe(1);
  });

  it("returns empty map when no URLs need rewriting", () => {
    const html = `<html><body><p>No assets here</p></body></html>`;
    const result = rewriteHtmlAssets(html, defaultContext);
    expect(result.rewrittenUrls.size).toBe(0);
  });
});

describe("rewriteCssAssets", () => {
  it("rewrites url() values with double quotes", () => {
    const css = `body { background: url("https://cdn.example.com/bg/pattern.png"); }`;
    const result = rewriteCssAssets(css, defaultContext);
    expect(result.content).toContain('url("./assets/images/pattern.png")');
    expect(result.rewrittenUrls.size).toBe(1);
  });

  it("rewrites url() values with single quotes", () => {
    const css = `body { background: url('https://cdn.example.com/bg/pattern.png'); }`;
    const result = rewriteCssAssets(css, defaultContext);
    expect(result.content).toContain("url('./assets/images/pattern.png')");
    expect(result.rewrittenUrls.size).toBe(1);
  });

  it("rewrites url() values without quotes", () => {
    const css = `body { background: url(https://cdn.example.com/bg/pattern.png); }`;
    const result = rewriteCssAssets(css, defaultContext);
    expect(result.content).toContain("url(./assets/images/pattern.png)");
    expect(result.rewrittenUrls.size).toBe(1);
  });

  it("rewrites @import url() statements", () => {
    const css = `@import url("https://cdn.example.com/styles/reset.css");`;
    const result = rewriteCssAssets(css, defaultContext);
    expect(result.content).toContain('@import url("./assets/css/reset.css")');
    expect(result.rewrittenUrls.size).toBe(1);
  });

  it("rewrites @import with bare string", () => {
    const css = `@import "https://cdn.example.com/styles/base.css";`;
    const result = rewriteCssAssets(css, defaultContext);
    expect(result.content).toContain('@import "./assets/css/base.css"');
    expect(result.rewrittenUrls.size).toBe(1);
  });

  it("rewrites @font-face src url()", () => {
    const css = `@font-face { font-family: 'Inter'; src: url("https://fonts.gstatic.com/s/inter/v12/inter.woff2") format("woff2"); }`;
    const result = rewriteCssAssets(css, defaultContext);
    expect(result.content).toContain('url("./assets/fonts/inter.woff2")');
    expect(result.rewrittenUrls.size).toBe(1);
  });

  it("does not rewrite relative url() values", () => {
    const css = `body { background: url("../images/local.png"); }`;
    const result = rewriteCssAssets(css, defaultContext);
    expect(result.content).toContain("../images/local.png");
    expect(result.rewrittenUrls.size).toBe(0);
  });

  it("does not rewrite data URIs in url()", () => {
    const css = `body { background: url("data:image/svg+xml;base64,abc123"); }`;
    const result = rewriteCssAssets(css, defaultContext);
    expect(result.content).toContain("data:image/svg+xml;base64,abc123");
    expect(result.rewrittenUrls.size).toBe(0);
  });

  it("handles multiple url() values in one CSS file", () => {
    const css = `
      body { background: url("https://cdn.example.com/bg.png"); }
      .icon { background-image: url("https://cdn.example.com/icon.svg"); }
      @font-face { src: url("https://fonts.example.com/font.woff2"); }
    `;
    const result = rewriteCssAssets(css, defaultContext);
    expect(result.content).toContain("./assets/images/bg.png");
    expect(result.content).toContain("./assets/images/icon.svg");
    expect(result.content).toContain("./assets/fonts/font.woff2");
    expect(result.rewrittenUrls.size).toBe(3);
  });

  it("generates correct relative paths for CSS in subdirectory", () => {
    const cssContext: RewriteContext = {
      baseUrl: "https://example.framer.app",
      currentFilePath: "assets/css/styles.css",
      assetDirectory: "assets",
    };
    const css = `body { background: url("https://cdn.example.com/hero.png"); }`;
    const result = rewriteCssAssets(css, cssContext);
    expect(result.content).toContain("../images/hero.png");
    expect(result.rewrittenUrls.size).toBe(1);
  });

  it("returns empty map when no URLs need rewriting", () => {
    const css = `body { color: red; font-size: 16px; }`;
    const result = rewriteCssAssets(css, defaultContext);
    expect(result.rewrittenUrls.size).toBe(0);
    expect(result.content).toBe(css);
  });

  it("rewrites @import with single quotes", () => {
    const css = `@import 'https://cdn.example.com/styles/theme.css';`;
    const result = rewriteCssAssets(css, defaultContext);
    expect(result.content).toContain("@import './assets/css/theme.css'");
    expect(result.rewrittenUrls.size).toBe(1);
  });
});
