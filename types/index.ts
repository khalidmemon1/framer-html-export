// Shared TypeScript interfaces and types for Framer HTML Export

export type ExportMode = "single" | "multi";

export interface ExportOptions {
  url: string;
  mode: ExportMode;
  environment: "production" | "development";
}

export interface ExportResult {
  success: boolean;
  zipBuffer?: Buffer;
  previewHtml?: string;
  screenshotUrl?: string;
  error?: string;
  stats: ExportStats;
}

export interface ExportStats {
  pagesExported: number;
  assetsDownloaded: number;
  totalSizeBytes: number;
  durationMs: number;
}

export type ExportPhase =
  | "fetching"
  | "parsing"
  | "cleaning"
  | "rewriting"
  | "packaging";

export interface ProgressUpdate {
  phase: ExportPhase;
  message: string;
  progress: number; // 0-100
}

export type AssetType = "css" | "js" | "image" | "font" | "video" | "other";

export interface Asset {
  originalUrl: string;
  type: AssetType;
  content: Buffer;
  localPath: string;
}

export interface ScrapedPage {
  url: string;
  html: string;
  assets: Asset[];
  /** Additional pages scraped in multi-page mode (includes their HTML) */
  subPages?: Array<{ url: string; html: string }>;
}

export interface ExportSession {
  id: string;
  createdAt: Date;
  expiresAt: Date;
  status: "processing" | "complete" | "error";
  zipBuffer: Buffer | null;
  previewHtml: string | null;
  stats: ExportStats | null;
  error: string | null;
}

export interface ValidationResult {
  isValid: boolean;
  error?: string;
  normalizedUrl?: string;
}

export interface ProcessedPage {
  filename: string; // e.g., "index.html", "about.html"
  content: string;
}

export interface PackageInput {
  pages: ProcessedPage[];
  assets: Asset[];
}

export interface PackageOutput {
  buffer: Buffer;
  fileCount: number;
  totalSize: number;
}

export interface CleaningResult {
  html: string;
  removedElements: number;
  removedScripts: number;
}

export type SSEEvent =
  | { type: "progress"; data: ProgressUpdate }
  | { type: "complete"; data: { downloadId: string; stats: ExportStats } }
  | { type: "error"; data: { message: string; remediation?: string } };
