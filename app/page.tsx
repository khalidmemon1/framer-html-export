"use client";

import { useState, useEffect, useRef } from "react";
import type { ExportMode, ExportStats } from "@/types";

type Status = "idle" | "validating" | "discovering" | "preview" | "processing" | "complete" | "error";

const LOADING_MESSAGES = [
  "Scraping pages…",
  "Cleaning HTML…",
  "Packaging archive…",
  "Almost done…",
];

const STEPS = [
  { icon: "🔗", label: "Paste URL", desc: "Enter your Framer site link" },
  { icon: "⚡", label: "Scrape", desc: "Extract pages and content" },
  { icon: "🧹", label: "Clean", desc: "Remove Framer branding" },
  { icon: "📦", label: "Download", desc: "Get your static HTML ZIP" },
];

function AnimatedNumber({ value }: { value: number }) {
  const [display, setDisplay] = useState(0);
  const ref = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    ref.current = setInterval(() => {
      setDisplay((prev) => {
        if (prev >= value) {
          if (ref.current) clearInterval(ref.current);
          return value;
        }
        const step = Math.max(1, Math.floor(value / 20));
        return Math.min(prev + step, value);
      });
    }, 40);
    return () => {
      if (ref.current) clearInterval(ref.current);
    };
  }, [value]);

  return <>{display}</>;
}

export default function Home() {
  const [url, setUrl] = useState("");
  const [mode, setMode] = useState<ExportMode>("single");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [stats, setStats] = useState<ExportStats | null>(null);
  const [discoveredPages, setDiscoveredPages] = useState<Array<{ url: string; title: string }>>([]);
  const [msgIndex, setMsgIndex] = useState(0);
  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (status !== "processing") return;
    const interval = setInterval(() => setMsgIndex((i) => (i + 1) % LOADING_MESSAGES.length), 2500);
    return () => clearInterval(interval);
  }, [status]);

  useEffect(() => {
    if (formRef.current) formRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [status]);

  async function handleExport(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setStats(null);

    if (mode === "multi") {
      setStatus("discovering");
      const res = await fetch("/api/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to discover pages");
        setStatus("error");
        return;
      }
      setDiscoveredPages(data.pages);
      setStatus("preview");
    } else {
      startExport();
    }
  }

  async function startExport() {
    setStatus("validating");
    const res = await fetch("/api/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, mode }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Export failed");
      setStatus("error");
      return;
    }
    setSessionId(data.sessionId);
    setStatus("processing");
    pollStatus(data.sessionId);
  }

  function pollStatus(id: string) {
    const interval = setInterval(async () => {
      const res = await fetch(`/api/download/${id}`);
      const data = await res.json();
      if (data.status === "complete") {
        clearInterval(interval);
        setStats(data.stats);
        setStatus("complete");
      } else if (data.status === "error") {
        clearInterval(interval);
        setError(data.error || "Export failed");
        setStatus("error");
      }
    }, 1500);
  }

  function handleDownload() {
    window.location.href = `/api/download/${sessionId}?file=1`;
  }

  function handleBack() {
    setStatus("idle");
    setDiscoveredPages([]);
  }

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden">
      {/* Background orbs */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="orb-1 absolute -top-40 -left-40 rounded-full opacity-70" />
        <div className="orb-2 absolute -bottom-40 -right-40 rounded-full opacity-60" />
        <div className="orb-3 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-50" />
        <div className="absolute inset-0 grid-overlay" />
      </div>

      {/* GitHub corner */}
      <a
        href="https://github.com/92kha/framer-html-export"
        target="_blank"
        rel="noopener noreferrer"
        className="fixed top-5 right-5 sm:top-7 sm:right-7 z-20 flex items-center gap-2 rounded-full bg-zinc-900/80 border border-zinc-800/50 backdrop-blur-sm px-4 py-2 text-xs text-zinc-500 hover:text-zinc-300 hover:border-zinc-700 transition-all"
        aria-label="View source on GitHub"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
        </svg>
        <span className="hidden sm:inline">View on GitHub</span>
      </a>

      <div className="relative z-10 flex flex-col items-center px-4 sm:px-6 pt-24 sm:pt-32 pb-20" ref={formRef}>
        <div className="w-full max-w-lg space-y-10">

          {/* === Hero === */}
          <div className="text-center space-y-4 animate-fade-in">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-zinc-900/80 border border-zinc-800/60 backdrop-blur-sm text-[11px] font-medium text-zinc-500 tracking-wide mb-1">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Free &amp; open source
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.1]">
              <span className="bg-gradient-to-r from-zinc-100 via-zinc-200 to-zinc-400 bg-clip-text text-transparent">
                Unframer
              </span>
            </h1>
            <p className="text-zinc-500 text-sm sm:text-base max-w-md mx-auto leading-relaxed">
              Export any Framer site to clean, static HTML — no branding, no runtime, ready to deploy anywhere.
            </p>
          </div>

          {/* === Steps row === */}
          <div className="grid grid-cols-4 gap-2 sm:gap-3 animate-fade-in">
            {STEPS.map((step, i) => (
              <div
                key={i}
                className="glass-card rounded-xl px-2 py-3 sm:px-3 sm:py-3.5 text-center transition-all hover:bg-zinc-800/40"
              >
                <div className="text-lg sm:text-xl mb-1" role="img" aria-hidden="true">{step.icon}</div>
                <div className="text-[10px] sm:text-xs font-semibold text-zinc-200 tracking-wide">{step.label}</div>
                <div className="text-[9px] sm:text-[10px] text-zinc-600 mt-0.5 leading-tight hidden sm:block">{step.desc}</div>
              </div>
            ))}
          </div>

          {/* === IDLE — Form card === */}
          {status === "idle" && (
            <div className="gradient-border-card animate-slide-up">
              <form onSubmit={handleExport} className="p-5 sm:p-6 space-y-5">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-zinc-500 tracking-wider uppercase">
                    Framer site URL
                  </label>
                  <input
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://yoursite.framer.app"
                    required
                    className="w-full rounded-xl bg-zinc-900/80 border border-zinc-800/80 px-4 py-3.5 text-sm text-zinc-100 placeholder:text-zinc-700 focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-500/50 transition-all"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-zinc-500 tracking-wider uppercase">
                    Export mode
                  </label>
                  <div className="flex gap-2.5">
                    {(["single", "multi"] as ExportMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMode(m)}
                        className={`flex-1 rounded-xl border px-4 py-3 text-sm font-medium transition-all ${
                          mode === m
                            ? "border-violet-500/40 bg-violet-500/10 text-violet-300 shadow-sm"
                            : "border-zinc-800 bg-zinc-900/60 text-zinc-500 hover:border-zinc-700 hover:text-zinc-300"
                        }`}
                      >
                        {m === "single" ? "Single page" : "Multi-page"}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full rounded-xl bg-gradient-to-b from-zinc-100 to-zinc-300 text-zinc-900 font-semibold py-3.5 text-sm tracking-wide transition-all hover:from-white hover:to-zinc-200 hover:shadow-lg hover:shadow-zinc-900/30 active:scale-[0.98]"
                >
                  Export site
                </button>
              </form>
            </div>
          )}

          {/* === DISCOVERING === */}
          {status === "discovering" && (
            <div className="glass-card rounded-2xl px-4 py-10 text-center animate-slide-up">
              <div className="flex items-center justify-center gap-1.5 mb-4">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="inline-block h-2.5 w-2.5 rounded-full bg-violet-500/70 animate-bounce"
                    style={{ animationDelay: `${i * 0.15}s`, animationDuration: "0.8s" }}
                  />
                ))}
              </div>
              <p className="text-zinc-500 text-sm">Discovering pages…</p>
            </div>
          )}

          {/* === PREVIEW === */}
          {status === "preview" && (
            <div className="space-y-4 animate-slide-up">
              <div className="glass-card rounded-2xl px-4 py-4 sm:px-5 sm:py-5">
                <p className="text-zinc-500 text-[11px] font-semibold tracking-wider uppercase mb-3">
                  <span className="text-zinc-100">{discoveredPages.length}</span> page{discoveredPages.length !== 1 ? "s" : ""} found
                </p>
                <div className="max-h-64 overflow-y-auto space-y-1 pr-1">
                  {discoveredPages.map((page, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-3 rounded-xl bg-zinc-800/30 px-3.5 py-2.5 text-xs transition-all hover:bg-zinc-800/50"
                    >
                      <span className="shrink-0 flex h-5 w-5 items-center justify-center rounded-md bg-zinc-800/80 text-zinc-500 font-mono text-[10px]">
                        {i + 1}
                      </span>
                      <span className="truncate text-zinc-200 font-medium">{page.title}</span>
                      <span className="shrink-0 text-zinc-600 ml-auto truncate max-w-[180px] hidden sm:block">
                        {page.url}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={handleBack}
                  className="flex-1 rounded-xl border border-zinc-800 bg-zinc-900/60 text-zinc-500 font-medium py-3 text-sm transition-all hover:bg-zinc-800 hover:text-zinc-200 active:scale-[0.98]"
                >
                  Back
                </button>
                <button
                  onClick={startExport}
                  className="flex-[2] rounded-xl bg-gradient-to-b from-zinc-100 to-zinc-300 text-zinc-900 font-semibold py-3 text-sm tracking-wide transition-all hover:from-white hover:to-zinc-200 hover:shadow-lg active:scale-[0.98]"
                >
                  Start export
                </button>
              </div>
            </div>
          )}

          {/* === PROCESSING / VALIDATING === */}
          {(status === "processing" || status === "validating") && (
            <div className="glass-card rounded-2xl px-4 py-10 text-center animate-slide-up">
              <div className="relative inline-flex mb-5">
                <div className="h-14 w-14 rounded-full border-2 border-zinc-800 border-t-violet-500 animate-spin" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="h-6 w-6 rounded-full bg-violet-500/20 animate-pulse" />
                </div>
              </div>
              <p className="text-zinc-400 text-sm font-medium">
                {status === "validating" ? "Starting export…" : LOADING_MESSAGES[msgIndex]}
              </p>
              <div className="mt-6 flex items-center justify-center gap-1.5">
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className="inline-block h-1.5 w-1.5 rounded-full bg-zinc-700"
                    style={{
                      animation: `pulse-glow 1.2s ease-in-out infinite`,
                      animationDelay: `${i * 0.2}s`,
                    }}
                  />
                ))}
              </div>
            </div>
          )}

          {/* === ERROR === */}
          {status === "error" && (
            <div className="glass-card rounded-2xl border-red-900/40 px-4 py-4 animate-slide-up">
              <div className="flex items-start gap-3 text-sm text-red-300">
                <span className="mt-0.5 shrink-0">⚠</span>
                <span>{error}</span>
              </div>
            </div>
          )}

          {/* === COMPLETE === */}
          {status === "complete" && stats && (
            <div className="space-y-4 animate-slide-up">
              <div className="gradient-border-card">
                <div className="p-5 sm:p-6 space-y-5">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </span>
                    <div>
                      <p className="text-sm font-medium text-zinc-200">Export complete</p>
                      <p className="text-[11px] text-zinc-600">Your site is ready for download</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-4 border-t border-zinc-800/50 pt-5">
                    <div className="text-center">
                      <p className="text-2xl font-bold text-zinc-100 tabular-nums">
                        <AnimatedNumber value={stats.pagesExported} />
                      </p>
                      <p className="text-[10px] text-zinc-600 font-semibold tracking-widest uppercase mt-1">Pages</p>
                    </div>
                    <div className="text-center">
                      <p className="text-2xl font-bold text-zinc-100 tabular-nums">
                        <AnimatedNumber value={stats.assetsDownloaded} />
                      </p>
                      <p className="text-[10px] text-zinc-600 font-semibold tracking-widest uppercase mt-1">Assets</p>
                    </div>
                    <div className="text-center">
                      <p className="text-2xl font-bold text-zinc-100 tabular-nums">
                        <AnimatedNumber value={Number((stats.totalSizeBytes / 1024).toFixed(0))} />
                      </p>
                      <p className="text-[10px] text-zinc-600 font-semibold tracking-widest uppercase mt-1">KB</p>
                    </div>
                  </div>
                </div>
              </div>
              <button
                onClick={handleDownload}
                className="w-full rounded-xl bg-gradient-to-b from-zinc-100 to-zinc-300 text-zinc-900 font-semibold py-3.5 text-sm tracking-wide transition-all hover:from-white hover:to-zinc-200 hover:shadow-lg hover:shadow-zinc-900/30 active:scale-[0.98] flex items-center justify-center gap-2"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                Download ZIP
              </button>
            </div>
          )}

          {/* === Footer === */}
          <div className="text-center pt-4 animate-fade-in">
            <p className="text-[11px] text-zinc-700 leading-relaxed">
              Built with Next.js, TypeScript &amp; Cheerio &middot;{" "}
              <a
                href="https://github.com/92kha/framer-html-export"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2 hover:text-zinc-500 transition-colors"
              >
                Open source on GitHub
              </a>
            </p>
          </div>

        </div>
      </div>
    </div>
  );
}
