import { NextRequest, NextResponse } from "next/server";
import { validateUrl } from "@/lib/url-validator";
import { scrapePage, getEnvironmentTimeout, urlToFilename } from "@/lib/scraping-pipeline";
import { removeWatermarks } from "@/lib/watermark-remover";
import { createZipPackage } from "@/lib/zip-packager";
import { createSession, updateSession } from "@/lib/session-store";
import type { ExportMode, ProcessedPage } from "@/types";

export async function POST(req: NextRequest) {
  const { url, mode = "single" }: { url: string; mode?: ExportMode } =
    await req.json();

  const validation = await validateUrl(url);
  if (!validation.isValid) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const session = createSession();
  const targetUrl = validation.normalizedUrl!;
  const timeout = getEnvironmentTimeout();

  (async () => {
    try {
      const scraped = await scrapePage({
        url: targetUrl,
        mode,
        timeout,
        useFallback: false,
        downloadAssets: false,
      });

      const { html: cleanedHtml } = removeWatermarks(scraped.html);

      // Build all page entries: main page + sub-pages
      const pages: ProcessedPage[] = [
        { filename: urlToFilename(scraped.url), content: cleanedHtml },
      ];
      for (const sub of scraped.subPages ?? []) {
        const { html: subHtml } = removeWatermarks(sub.html);
        pages.push({ filename: urlToFilename(sub.url), content: subHtml });
      }

      const pkg = await createZipPackage({ pages, assets: [] });

      updateSession(session.id, {
        status: "complete",
        zipBuffer: pkg.buffer,
        previewHtml: cleanedHtml,
        stats: {
          pagesExported: pages.length,
          assetsDownloaded: 0,
          totalSizeBytes: pkg.totalSize,
          durationMs: 0,
        },
      });
    } catch (err) {
      updateSession(session.id, {
        status: "error",
        error: err instanceof Error ? err.message : "Unknown error",
      });
    }
  })();

  return NextResponse.json({ sessionId: session.id });
}
