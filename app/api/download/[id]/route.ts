import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session-store";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const session = getSession(id);

  if (!session) {
    return NextResponse.json({ error: "Session not found or expired" }, { status: 404 });
  }

  // ?file=1 → serve the ZIP for download
  if (req.nextUrl.searchParams.get("file") === "1") {
    if (session.status !== "complete" || !session.zipBuffer) {
      return NextResponse.json({ error: "Export not ready" }, { status: 400 });
    }
    return new NextResponse(session.zipBuffer as unknown as BodyInit, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="framer-export.zip"`,
      },
    });
  }

  // Default → return status JSON for polling
  if (session.status === "processing") {
    return NextResponse.json({ status: "processing" });
  }

  if (session.status === "error") {
    return NextResponse.json({ status: "error", error: session.error });
  }

  return NextResponse.json({ status: "complete", stats: session.stats });
}
