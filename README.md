# Coding Club Resource Hub

<div align="center">

![Next.js](https://img.shields.io/badge/Next.js-16.3.5-black?style=for-the-badge&logo=next.js)
![React](https://img.shields.io/badge/React-19.2.8-61DAFB?style=for-the-badge&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.0-3178C6?style=for-the-badge&logo=typescript)
![Prisma](https://img.shields.io/badge/Prisma-6.12.0-2D3748?style=for-the-badge&logo=prisma)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-14+-336791?style=for-the-badge&logo=postgresql)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss)

**A centralized academic & project resource discovery platform built by the Coding Club, National Institute of Technology Andhra Pradesh (NIT Andhra Pradesh).**

[Quickstart](docs/SETUP_GUIDE.md) • [Features](#key-features) • [Architecture](#architecture-overview) • [Documentation](#documentation) • [Tech Stack](#technology-stack)

</div>

---

## Overview

The **Coding Club Resource Hub** helps students and club members discover, upload, organize, bookmark, and securely access curated project materials, academic notes, lecture slides, research papers, code files, spreadsheets, and verified external learning links in one place.

---

## Key Features

- **Institutional Google OAuth (NIT-AP)**: Sign-in restricted to verified `@student.nitandhra.ac.in` Google accounts with automatic roll number parsing (`email.split("@")[0]`) and database user syncing.
- **Rich Multi-File & Link Bundles**: Upload up to 20 files per resource (`30 MB` max per file, `60 MB` total per resource) across 37 allowed extensions (documents, PDFs, Office/ODF formats, images, archives, and source/notebook files) with magic-byte and UTF-8 validation, alongside external links.
- **Google Safe Browsing Link Scanning**: Real-time threat validation via `/api/verify-link` and during upload/edit mutations to block malware, social engineering, and unwanted software; links saved during an upstream Safe Browsing outage are clearly badged as `Unverified`.
- **Tokenized Search, Autocomplete & Filtering**: Structured search bar with live suggestions (`/api/resources/suggestions`), token filters (`title:`, `author:`, `tag:`, `type:`), multi-tag filtering, and chronological or alphabetical sorting with paginated `"Load more"` support.
- **Authenticated File Serving & Previews**: Private local storage (`storage/uploads`) served only behind authenticated `/api/files/[fileId]` (`GET`/`HEAD`) handlers with `Content-Security-Policy: sandbox` for inline PDF/image/text previews and automatic download fallbacks on errors.
- **Zero-Dependency Chunked Streaming ZIP Downloads**: Custom streaming ZIP packager (`64 KB` chunk buffers with CRC32 checksums and Data Descriptors) that bundles a resource's files on demand without buffering full archives in RAM.
- **Owner & Moderator Management**: Resource owners can edit titles, tags, files, and links in place (`EditResourceModal`); both owners and configured moderators (`MODERATOR_EMAILS`) can safely delete resources (`DeleteResourceDialog` + `DELETE /api/resources/[id]`) with automatic cleanup of orphaned folders and unreferenced disk files.
- **Personalized Home Dashboard**: Sections for **Saved Resources** (idempotent bookmark toggling) and **Recently Viewed** history, ordered chronologically by default.
- **Adaptive View Transitions Theming**: Built-in dark and light modes powered by CSS custom properties and the native browser `::view-transition` circular reveal API.

---

## Application Routes & Navigation

| Route | Page | Purpose |
| :--- | :--- | :--- |
| `/` | Entry | Redirects unauthenticated visitors to `/login` (which forwards signed-in users to `/home`) |
| `/login` | Sign-in | Institutional Google OAuth (`@student.nitandhra.ac.in`) sign-in and theme toggle |
| `/home` | Dashboard | Tokenized search across your **Saved Resources** and **Recently Viewed** shelves |
| `/browse` | Resource Catalog | Full catalog with tokenized search, sorting, and `"Load more"` pagination |
| `/create` | Create Resource | Drag-and-drop file upload (up to `30 MB`/`60 MB`), tag builder, and Safe Browsing link check |
| `/resource/[id]` | Resource Details | Inline file previews (PDF, images, text), single-file & ZIP downloads, bookmarking, edit modal, and delete confirmation |
| `/saved` | Saved Resources | Filterable catalog of all bookmarked resources in recently saved order |
| `/recently-viewed` | History | Filterable history of recently viewed resources in chronological order |
| `/uploaded` / `/my-resources` | My Resources | Manage, filter, and delete resources authored by the signed-in user |

---

## Architecture Overview

```mermaid
graph LR
    User["Student / Member Browser"]

    subgraph App["Next.js 16 (SourceCode)"]
        RSC["React Server Components<br/>(home, browse, detail, saved, recent, uploaded)"]
        CC["Client Components<br/>(TokenizedSearchBar, EditResourceModal, DeleteResourceDialog)"]
        API["Route Handlers<br/>(/api/resources, /api/files, /api/verify-link, /api/auth)"]
        Prisma["Prisma ORM (src/lib/db.ts)"]
        SafeBrowsing["Safe Browsing Validator"]
        ZipWriter["Chunked Streaming ZIP Writer"]
    end

    subgraph External["Storage & Services"]
        DB[("PostgreSQL Database")]
        Uploads[("Private Disk (storage/uploads)")]
        GoogleAuth["Google OAuth 2.0"]
        GoogleAPI["Google Safe Browsing API v4"]
    end

    User <--> App
    RSC --> Prisma
    CC <--> API
    API --> Prisma
    API --> SafeBrowsing
    API --> ZipWriter
    API <--> Uploads
    Prisma <--> DB
    ZipWriter <--> Uploads
    SafeBrowsing <--> GoogleAPI
    App <--> GoogleAuth
```

---

## Project Structure

```text
CodingClubResourceHub/
├── SourceCode/                    # Next.js Full-Stack Application
│   ├── src/
│   │   ├── app/                   # App Router pages and API route handlers
│   │   │   ├── api/               # Authenticated backend route handlers
│   │   │   │   ├── auth/          # Auth.js (NextAuth v5) Google OAuth routes
│   │   │   │   ├── files/[fileId]/ # Authenticated inline/attachment file serving (GET, HEAD)
│   │   │   │   ├── resources/     # Resource CRUD (GET, POST, PATCH, DELETE), save, recent, saved, uploaded, suggestions, download
│   │   │   │   └── verify-link/   # Google Safe Browsing URL scanner route
│   │   │   ├── browse/            # Browse & search catalog
│   │   │   ├── create/            # Resource upload page
│   │   │   ├── home/              # Personalized dashboard
│   │   │   ├── login/             # Institutional Google sign-in page
│   │   │   ├── my-resources/      # Alias for /uploaded
│   │   │   ├── resource/[id]/     # Resource detail viewer, previewer, edit & delete modals
│   │   │   ├── saved/             # Saved bookmarks list
│   │   │   ├── recently-viewed/   # Viewed resources history
│   │   │   └── uploaded/          # User-uploaded resources list
│   │   ├── components/            # Reusable UI & Resource components
│   │   │   ├── layout/            # Navbar, Footer
│   │   │   ├── resources/         # ResourceCard, ResourceFileItem, TagMultiSelect, EditResourceModal, DeleteResourceDialog, LoadMoreButton, Breadcrumb, ResourceStatusBanner
│   │   │   ├── search/            # TokenizedSearchBar
│   │   │   ├── shared/            # ListPage styles, Skeletons, StateStyles, GameOfLifeCanvas
│   │   │   ├── ui/                # Custom SVG icons (Icons.tsx)
│   │   │   └── ThemeToggle.tsx    # Dark/light theme reveal toggle
│   │   ├── lib/                   # DB client, queries, storage, uploadRules, safeBrowsing, rateLimit, validation, resourceFilter, filePreview, theme
│   │   ├── types/                 # Shared TypeScript definitions
│   │   └── auth.ts                # Auth.js v5 configuration and domain guard
│   ├── prisma/                    # Prisma schema definition
│   │   └── schema.prisma
│   ├── DBSchema/                  # SQL DDL schemas and fix scripts
│   ├── public/                    # Static public assets (logos, icons)
│   ├── storage/uploads/           # Private uploaded file storage (served via /api/files)
│   ├── tests/                     # Vitest API integration and unit test suite
│   ├── package.json
│   ├── vitest.config.mts
│   └── biome.json                 # Biome linting and formatting rules
│
├── docs/                          # Technical Documentation
│   ├── ARCHITECTURE.md
│   ├── DATABASE_SCHEMA.md
│   ├── API_REFERENCE.md
│   └── SETUP_GUIDE.md
│
└── README.md                      # Project documentation entry point
```

## Documentation

For detailed design notes and setup instructions, see the files in `docs/` (note: some sections in `docs/` predate newer endpoints and tokenized search updates):

- [**System Architecture**](docs/ARCHITECTURE.md)
- [**Database Schema**](docs/DATABASE_SCHEMA.md)
- [**REST API Reference**](docs/API_REFERENCE.md)
- [**Setup & Contribution Guide**](docs/SETUP_GUIDE.md)

---

## Available Scripts

Inside `SourceCode/`:

- `npm run dev`: Starts the Next.js development server.
- `npm run build`: Compiles the application for production.
- `npm run start`: Starts the compiled production server.
- `npm run lint`: Runs `biome check` across the project.
- `npm run format`: Formats source files using Biome (`biome format --write`).
- `npm test`: Runs the Vitest unit and API integration test suite (`vitest run` against the test database).
- `npm run test:watch`: Runs Vitest in watch mode.

Git hooks via Husky run `tsc --noEmit`, `npm run lint`, and `prisma validate` on commit, and `npm test` on push.

---

## Technology Stack

- **Framework**: [Next.js](https://nextjs.org/) 16 (App Router)
- **Frontend UI**: [React](https://react.dev/) 19 & [Tailwind CSS](https://tailwindcss.com/) v4
- **Language**: [TypeScript](https://www.typescriptlang.org/) 5
- **Database & ORM**: [PostgreSQL](https://www.postgresql.org/) 14+ & [Prisma ORM](https://www.prisma.io/) 6
- **Authentication**: [Auth.js / NextAuth](https://authjs.dev/) v5
- **Validation**: [Zod](https://zod.dev/) v4
- **Icons**: [Lucide React](https://lucide.dev/)
- **Testing**: [Vitest](https://vitest.dev/) v4
- **Linter & Formatter**: [Biome](https://biomejs.dev/) 2.4
- **Link Security**: [Google Safe Browsing API](https://developers.google.com/safe-browsing) v4

---

## License & Credits

Created by the Coding Club, National Institute of Technology Andhra Pradesh. Check [LICENSE](LICENSE) for more information.
