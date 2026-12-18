# Setup

> Website 1.x historical record. The networking-first V2 branch uses the [V2 implementation record](implementation/VSGH-WEB-V2-IMPLEMENTATION-REPORT.md) and [custom CMS architecture](cms-v2/ARCHITECTURE.md) for current development.

## Runtime

- Node.js 20.9 or later (`.nvmrc` pins major 20 for CI)
- npm 10 or later
- Git

## Install

```bash
npm ci
cp .env.example .env.local
```

`.env.local` is gitignored. Fill Sanity values only after a VSGH Sanity project is provisioned.

## Commands

| Command             | Purpose                             |
| ------------------- | ----------------------------------- |
| `npm run dev`       | Local Next.js server                |
| `npm run build`     | Production build                    |
| `npm start`         | Serve production build              |
| `npm run lint`      | ESLint                              |
| `npm run typecheck` | `tsc --noEmit`                      |
| `npm test`          | Vitest                              |
| `npm run format`    | Prettier write                      |
| `npm run studio`    | Sanity Studio on :3333 (not public) |
| `npm run sbom`      | CycloneDX SBOM                      |

## CMS

Sanity Studio is a separate process (`npm run studio`). Do not mount it on vsghindia.com. See `docs/CMS.md` and `docs/cms/VSGH-PUBLIC-CONTENT-ADMINISTRATION-001.md`.
