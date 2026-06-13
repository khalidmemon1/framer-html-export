import { NextRequest, NextResponse } from "next/server";
import { validateUrl } from "@/lib/url-validator";
import { discoverPages } from "@/lib/scraping-pipeline";

export async function POST(req: NextRequest) {
  const { url }: { url: string } = await req.json();

  if (!url || typeof url !== "string") {
    return NextResponse.json({ error: "URL is required" }, { status: 400 });
  }

  const validation = await validateUrl(url);
  if (!validation.isValid) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  try {
    const pages = await discoverPages(validation.normalizedUrl!);
    return NextResponse.json({ pages, total: pages.length });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to discover pages" },
      { status: 500 }
    );
  }
}
