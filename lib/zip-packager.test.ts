import { describe, it, expect } from "vitest";
import { createZipPackage } from "./zip-packager";
import type { PackageInput, Asset, ProcessedPage } from "@/types";

describe("createZipPackage", () => {
  it("should create a ZIP with a single page at root", async () => {
    const input: PackageInput = {
      pages: [{ filename: "index.html", content: "<html><body>Hello</body></html>" }],
      assets: [],
    };

    const result = await createZipPackage(input);

    expect(result.buffer).toBeInstanceOf(Buffer);
    expect(result.buffer.length).toBeGreaterThan(0);
    expect(result.fileCount).toBe(1);
    expect(result.totalSize).toBe(Buffer.from(input.pages[0].content, "utf-8").length);
  });

  it("should include multiple pages at root level", async () => {
    const input: PackageInput = {
      pages: [
        { filename: "index.html", content: "<html><body>Home</body></html>" },
        { filename: "about.html", content: "<html><body>About</body></html>" },
      ],
      assets: [],
    };

    const result = await createZipPackage(input);

    expect(result.fileCount).toBe(2);
    expect(result.totalSize).toBe(
      Buffer.from(input.pages[0].content, "utf-8").length +
      Buffer.from(input.pages[1].content, "utf-8").length
    );
  });

  it("should organize assets into type-specific subdirectories", async () => {
    const cssAsset: Asset = {
      originalUrl: "https://cdn.example.com/styles.css",
      type: "css",
      content: Buffer.from("body { color: red; }"),
      localPath: "css/styles.css",
    };

    const imageAsset: Asset = {
      originalUrl: "https://cdn.example.com/hero.png",
      type: "image",
      content: Buffer.from("fake-image-data"),
      localPath: "images/hero.png",
    };

    const fontAsset: Asset = {
      originalUrl: "https://fonts.example.com/inter.woff2",
      type: "font",
      content: Buffer.from("fake-font-data"),
      localPath: "fonts/inter.woff2",
    };

    const input: PackageInput = {
      pages: [{ filename: "index.html", content: "<html></html>" }],
      assets: [cssAsset, imageAsset, fontAsset],
    };

    const result = await createZipPackage(input);

    expect(result.fileCount).toBe(4); // 1 page + 3 assets
    expect(result.totalSize).toBe(
      Buffer.from("<html></html>", "utf-8").length +
      cssAsset.content.length +
      imageAsset.content.length +
      fontAsset.content.length
    );
  });

  it("should handle JS and video asset types", async () => {
    const jsAsset: Asset = {
      originalUrl: "https://cdn.example.com/app.js",
      type: "js",
      content: Buffer.from("console.log('hello');"),
      localPath: "js/app.js",
    };

    const videoAsset: Asset = {
      originalUrl: "https://cdn.example.com/bg.mp4",
      type: "video",
      content: Buffer.from("fake-video-data"),
      localPath: "videos/bg.mp4",
    };

    const input: PackageInput = {
      pages: [{ filename: "index.html", content: "<html></html>" }],
      assets: [jsAsset, videoAsset],
    };

    const result = await createZipPackage(input);

    expect(result.fileCount).toBe(3); // 1 page + 2 assets
  });

  it("should handle empty input gracefully", async () => {
    const input: PackageInput = {
      pages: [],
      assets: [],
    };

    const result = await createZipPackage(input);

    expect(result.buffer).toBeInstanceOf(Buffer);
    expect(result.fileCount).toBe(0);
    expect(result.totalSize).toBe(0);
  });

  it("should correctly calculate total size across all files", async () => {
    const pageContent = "<html><body>Test page content</body></html>";
    const cssContent = "h1 { font-size: 2rem; }";

    const input: PackageInput = {
      pages: [{ filename: "index.html", content: pageContent }],
      assets: [
        {
          originalUrl: "https://cdn.example.com/style.css",
          type: "css",
          content: Buffer.from(cssContent),
          localPath: "css/style.css",
        },
      ],
    };

    const result = await createZipPackage(input);

    const expectedSize =
      Buffer.from(pageContent, "utf-8").length +
      Buffer.from(cssContent).length;

    expect(result.totalSize).toBe(expectedSize);
  });

  it("should handle 'other' asset type", async () => {
    const input: PackageInput = {
      pages: [{ filename: "index.html", content: "<html></html>" }],
      assets: [
        {
          originalUrl: "https://cdn.example.com/data.json",
          type: "other",
          content: Buffer.from('{"key": "value"}'),
          localPath: "other/data.json",
        },
      ],
    };

    const result = await createZipPackage(input);

    expect(result.fileCount).toBe(2);
  });
});
