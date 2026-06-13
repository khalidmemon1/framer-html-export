# Unframer

Export any published Framer site to clean, static HTML — no branding, no runtime, ready to deploy anywhere.

## Features

- **Scrape any Framer site** — paste a URL and get the full HTML
- **Single or multi-page** — export one page or discover and export all internal pages
- **Removes Framer branding** — strips badges, telemetry, and analytics scripts
- **Preserves CDN URLs** — keeps original asset paths so everything still loads
- **ZIP download** — comes as a ready-to-deploy archive

## Quick start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), paste a Framer site URL, and export.

## Production deploy

```bash
npm run build
npm start
```

Deploy to Vercel, Netlify, Railway, or any Node.js host.

### Vercel (recommended)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new)

## Tech stack

- [Next.js](https://nextjs.org/) 16 — App Router, server actions
- [TypeScript](https://www.typescriptlang.org/) — full type safety
- [Cheerio](https://cheerio.js.org/) — server-side HTML parsing
- [Archiver](https://github.com/archiverjs/node-archiver) — ZIP generation
- [Tailwind CSS v4](https://tailwindcss.com/) — styling
- [Vitest](https://vitest.dev/) — testing

## Project structure

```
app/
├── layout.tsx          # Root layout, SEO metadata
├── page.tsx            # Main UI (form, preview, results)
├── globals.css         # Global styles, animations
└── api/
    ├── export/route.ts # POST — start an export
    ├── discover/route.ts # POST — discover pages (multi-page mode)
    └── download/[id]/route.ts # GET — poll status / download ZIP
lib/
├── scraping-pipeline.ts # Core: fetch HTML, extract URLs, scrape pages
├── watermark-remover.ts # Remove Framer badges & telemetry
├── asset-rewriter.ts    # Rewrite CDN URLs to local paths
├── zip-packager.ts      # Assemble ZIP archive
├── url-validator.ts     # Validate Framer site URLs
├── session-store.ts     # In-memory session management
├── constants.ts         # Framer patterns, timeouts, config
└── *.test.ts            # Vitest unit tests
types/
└── index.ts             # Shared TypeScript interfaces
```

## Contributing

1. Fork the repo
2. Create a feature branch (`git checkout -b feat/my-change`)
3. Commit your changes (`git commit -m 'Add some feature'`)
4. Push to the branch (`git push origin feat/my-change`)
5. Open a Pull Request

All PRs require review before merging. Run `npm test` and `npx tsc --noEmit` before submitting.

## License

MIT
