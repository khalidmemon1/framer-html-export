import { PassThrough } from "stream";
import type { PackageInput, PackageOutput, AssetType } from "@/types";

const ASSET_SUBDIRECTORY: Record<AssetType, string> = {
  css: "css",
  js: "js",
  image: "images",
  font: "fonts",
  video: "videos",
  other: "other",
};

export async function createZipPackage(input: PackageInput): Promise<PackageOutput> {
  const { pages, assets } = input;

  // Dynamic import for ESM-only archiver v8
  // @ts-expect-error - @types/archiver v7 uses old function API, archiver v8 uses named classes
  const { ZipArchive } = await import("archiver");

  return new Promise<PackageOutput>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalSize = 0;
    let fileCount = 0;

    const archive = new ZipArchive();
    const passthrough = new PassThrough();

    passthrough.on("data", (chunk: Buffer) => chunks.push(chunk));
    passthrough.on("end", () =>
      resolve({ buffer: Buffer.concat(chunks), fileCount, totalSize })
    );

    archive.on("error", reject);
    archive.pipe(passthrough);

    for (const page of pages) {
      const content = Buffer.from(page.content, "utf-8");
      totalSize += content.length;
      fileCount++;
      archive.append(content, { name: page.filename });
    }

    for (const asset of assets) {
      const subdirectory = ASSET_SUBDIRECTORY[asset.type] ?? "other";
      const filename = asset.localPath.split("/").pop() || "unknown";
      totalSize += asset.content.length;
      fileCount++;
      archive.append(asset.content, { name: `assets/${subdirectory}/${filename}` });
    }

    archive.finalize();
  });
}
