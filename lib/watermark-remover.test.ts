import { describe, it, expect } from "vitest";
import { removeWatermarks } from "./watermark-remover";

describe("removeWatermarks", () => {
  it("removes elements with data-framer-badge attribute", () => {
    const html = `<html><body><div>User content</div><div data-framer-badge>Made in Framer</div></body></html>`;
    const result = removeWatermarks(html);
    expect(result.html).not.toContain("data-framer-badge");
    expect(result.html).toContain("User content");
    expect(result.removedElements).toBe(1);
  });

  it("removes elements with .framer-badge class", () => {
    const html = `<html><body><p>Hello</p><span class="framer-badge">Badge</span></body></html>`;
    const result = removeWatermarks(html);
    expect(result.html).not.toContain("framer-badge");
    expect(result.html).toContain("Hello");
    expect(result.removedElements).toBe(1);
  });

  it("removes links to framer.com/badge", () => {
    const html = `<html><body><a href="https://framer.com/badge/site">Framer</a><a href="https://example.com">Keep</a></body></html>`;
    const result = removeWatermarks(html);
    expect(result.html).not.toContain("framer.com/badge");
    expect(result.html).toContain("https://example.com");
    expect(result.removedElements).toBe(1);
  });

  it("removes #__framer-badge-container element", () => {
    const html = `<html><body><div id="__framer-badge-container">Badge</div><main>Content</main></body></html>`;
    const result = removeWatermarks(html);
    expect(result.html).not.toContain("__framer-badge-container");
    expect(result.html).toContain("Content");
    expect(result.removedElements).toBe(1);
  });

  it("removes script tags with Framer telemetry src URLs", () => {
    const html = `<html><head><script src="https://framer.com/analytics/track.js"></script><script src="https://cdn.example.com/app.js"></script></head><body></body></html>`;
    const result = removeWatermarks(html);
    expect(result.html).not.toContain("framer.com/analytics");
    expect(result.html).toContain("cdn.example.com/app.js");
    expect(result.removedScripts).toBe(1);
  });

  it("removes script tags with events.framer.com src", () => {
    const html = `<html><head><script src="https://events.framer.com/v1/collect"></script></head><body></body></html>`;
    const result = removeWatermarks(html);
    expect(result.html).not.toContain("events.framer.com");
    expect(result.removedScripts).toBe(1);
  });

  it("removes inline scripts containing Framer tracking code", () => {
    const html = `<html><head><script>window.frameranalytics = { track: function() {} };</script><script>console.log("user script");</script></head><body></body></html>`;
    const result = removeWatermarks(html);
    expect(result.html).not.toContain("frameranalytics");
    expect(result.html).toContain("user script");
    expect(result.removedScripts).toBe(1);
  });

  it("removes inline scripts containing __framer- patterns", () => {
    const html = `<html><head><script>var __framer-tracking = true;</script></head><body><p>Keep me</p></body></html>`;
    const result = removeWatermarks(html);
    expect(result.html).not.toContain("__framer-");
    expect(result.html).toContain("Keep me");
    expect(result.removedScripts).toBe(1);
  });

  it("removes style blocks referencing Framer badge", () => {
    const html = `<html><head><style>.framer-badge { display: block; position: fixed; }</style><style>.user-class { color: red; }</style></head><body></body></html>`;
    const result = removeWatermarks(html);
    expect(result.html).not.toContain("framer-badge");
    expect(result.html).toContain("user-class");
    expect(result.removedElements).toBe(1);
  });

  it("removes style blocks referencing __framer-badge-container", () => {
    const html = `<html><head><style>#__framer-badge-container { z-index: 9999; }</style></head><body></body></html>`;
    const result = removeWatermarks(html);
    expect(result.html).not.toContain("__framer-badge-container");
    expect(result.removedElements).toBe(1);
  });

  it("preserves all user-authored content", () => {
    const html = `<html><head><title>My Site</title><style>body { background: #000; }</style><script>console.log("init");</script></head><body><header><nav>Menu</nav></header><main><h1>Welcome</h1><p>Content here</p><img src="photo.jpg"></main><footer>Footer</footer></body></html>`;
    const result = removeWatermarks(html);
    expect(result.html).toContain("My Site");
    expect(result.html).toContain("body { background: #000; }");
    expect(result.html).toContain('console.log("init");');
    expect(result.html).toContain("Menu");
    expect(result.html).toContain("Welcome");
    expect(result.html).toContain("Content here");
    expect(result.html).toContain("photo.jpg");
    expect(result.html).toContain("Footer");
    expect(result.removedElements).toBe(0);
    expect(result.removedScripts).toBe(0);
  });

  it("handles HTML with multiple Framer elements at once", () => {
    const html = `<html><head><script src="https://events.framer.com/collect"></script><script>window.frameranalytics = {};</script><style>.framer-badge { display: block; }</style></head><body><div data-framer-badge>Badge</div><div id="__framer-badge-container">Container</div><main>User content</main></body></html>`;
    const result = removeWatermarks(html);
    expect(result.html).toContain("User content");
    expect(result.html).not.toContain("data-framer-badge");
    expect(result.html).not.toContain("__framer-badge-container");
    expect(result.html).not.toContain("events.framer.com");
    expect(result.html).not.toContain("frameranalytics");
    expect(result.removedElements).toBeGreaterThanOrEqual(3); // 2 badge elements + 1 style
    expect(result.removedScripts).toBe(2);
  });

  it("returns unchanged HTML when no Framer elements present", () => {
    const html = `<html><head><title>Clean</title></head><body><p>No Framer here</p></body></html>`;
    const result = removeWatermarks(html);
    expect(result.html).toContain("No Framer here");
    expect(result.removedElements).toBe(0);
    expect(result.removedScripts).toBe(0);
  });
});
