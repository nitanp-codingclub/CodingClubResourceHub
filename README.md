# Coding Club Resource Hub

<div align="center">

![Next.js](https://img.shields.io/badge/Next.js-16.3.5-black?style=for-the-badge&logo=next.js)
![React](https://img.shields.io/badge/React-19.2.8-61DAFB?style=for-the-badge&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.0-3178C6?style=for-the-badge&logo=typescript)
![Prisma](https://img.shields.io/badge/Prisma-6.12.0-2D3748?style=for-the-badge&logo=prisma)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-14+-336791?style=for-the-badge&logo=postgresql)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss)

**A modern, centralized academic & project resource discovery platform built by the Coding Club, National Institute of Technology Andhra Pradesh (NIT Andhra Pradesh).**

[Quickstart](docs/SETUP_GUIDE.md) • [Features](#key-features) • [Architecture](#architecture-overview) • [Documentation](#documentation) • [Tech Stack](#technology-stack)

</div>

---

## Overview

The **Coding Club Resource Hub** is designed to help students, developers, and club members discover, organize, save, and access curated project-related materials, academic notes, lecture slides, research papers, PDFs, code templates, spreadsheets, and verified external learning links in one place.

---

## Key Features

- **Institutional Google OAuth (NIT-AP)**: Fast sign-in restricted to `@*.nitandhra.ac.in` domain accounts with automatic student roll number extraction.
- **Rich Resource Uploads**: Support for multi-file attachments (PDF, DOC, PPT, XLS, TXT, images) and external web references with automatic tagging.
- **Google Safe Browsing Link Scanning**: Real-time validation of user-submitted external links against Google's Safe Browsing API v4 to shield students from malware and phishing threats.
- **Dynamic Search & Filtering**: Multi-tag filtering, keyword search, format-specific filters, and sorting (latest, oldest, alphabetical).
- **Personalized Home Dashboard**: Dedicated sections for **Recently Viewed** resources and **Saved Bookmarks** for instant retrieval.
- **Zero-Dependency Streaming ZIP Downloads**: Custom high-performance in-memory ZIP writer that bundles all files for a resource on the fly without heavy third-party compression packages.
- **Owner Edit & Management Suite**: Authors can update resource titles, re-tag resources, append or remove files, and manage external links.
- **Modern Adaptive Theming**: Built-in dark/light mode toggle utilizing CSS variables and the native browser View Transitions API for smooth circular transition reveals.

---

## Application Routes & Navigation

| Route | Page | Purpose |
| :--- | :--- | :--- |
| `/` | Landing / Entry | Redirects to `/login` (which forwards authenticated users to `/home`) |
| `/login` | Sign-in | Institutional Google OAuth sign-in |
| `/home` | Dashboard | Personalized dashboard with stats, recently viewed, and saved resources |
| `/browse` | Resource Catalog | Search, filter by tags, filter by file types, and sort resources |
| `/create` | Create Resource | Upload files, add links, verify URLs, and assign subject tags |
| `/resource/[id]` | Resource Details | View files, stream downloads, access links, and owner edit modal |
| `/saved` | Saved Resources | Dedicated catalog of all bookmarked resources |
| `/recently-viewed` | History | Chronological history of recently viewed resources |
| `/uploaded` / `/my-resources` | My Uploads | Manage resources authored by the logged-in user |

---

## Architecture Overview

```mermaid
graph LR
    User["Student / Member Browser"]

    subgraph App["Next.js 16 (SourceCode)"]
        RSC["React Server Components<br/>(home, browse, detail)"]
        CC["Client Components<br/>(BrowseContent, EditModal)"]
        API["Route Handlers<br/>(/api/resources, /api/auth)"]
        Prisma["Prisma ORM (src/lib/db.ts)"]
        SafeBrowsing["Safe Browsing Validator"]
        ZipWriter["Buffer ZIP Packager"]
    end

    subgraph External["Storage & Services"]
        DB[("PostgreSQL Database")]
        Uploads[("Local Disk (public/uploads)")]
        GoogleAuth["Google OAuth 2.0"]
        GoogleAPI["Google Safe Browsing API"]
    end

    User <--> App
    RSC --> Prisma
    CC <--> API
    API --> Prisma
    API --> SafeBrowsing
    API --> ZipWriter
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
│   │   │   ├── api/               # Backend API endpoints
│   │   │   │   ├── auth/          # NextAuth Google OAuth route
│   │   │   │   ├── resources/     # Resource CRUD, saves, recent, uploaded, download
│   │   │   │   └── verify-link/   # Safe Browsing link validator route
│   │   │   ├── browse/            # Browse & search catalog
│   │   │   ├── create/            # Resource upload page
│   │   │   ├── home/              # Dashboard
│   │   │   ├── login/             # Sign-in page
│   │   │   ├── my-resources/      # User-uploaded resources list (alias)
│   │   │   ├── resource/[id]/     # Resource detail view & editor
│   │   │   ├── saved/             # Bookmarks list
│   │   │   ├── recently-viewed/   # Access history
│   │   │   └── uploaded/          # User-uploaded resources list
│   │   ├── components/            # Reusable UI & Resource components
│   │   │   ├── layout/            # Navbar, Footer
│   │   │   ├── resources/         # ResourceCard, FilterBar, TagMultiSelect, EditModal
│   │   │   ├── shared/            # Common layouts and skeletons
│   │   │   └── ui/                # Buttons, Inputs, Modals, Tags, Lucide Icons
│   │   ├── lib/                   # Database client, queries, storage, theme
│   │   ├── types/                 # TypeScript type definitions
│   │   └── auth.ts                # NextAuth v5 authentication configuration
│   ├── prisma/                    # Prisma Schema definition
│   │   └── schema.prisma
│   ├── DBSchema/                  # SQL DDL schemas and migration scripts
│   ├── public/                    # Static assets and uploads
│   ├── package.json
│   └── biome.json                 # Biome linting and formatting rules
│
├── docs/                          # Detailed Technical Documentation
│   ├── ARCHITECTURE.md            # In-depth architectural & security specification
│   ├── DATABASE_SCHEMA.md         # Database ER diagram, table schemas, and indexes
│   ├── API_REFERENCE.md           # REST API endpoints, request bodies, and responses
│   └── SETUP_GUIDE.md             # Local setup, environment config, and troubleshooting
│
└── README.md                      # Project documentation entry point
```

## Documentation

For comprehensive technical specifications, please consult the dedicated documentation in the `docs/` directory:

- [**System Architecture**](docs/ARCHITECTURE.md): Deep dive into server components, auth flow, security model, and storage runtime.
- [**Database Schema**](docs/DATABASE_SCHEMA.md): Complete ER diagram, table specifications, foreign keys, and indexes.
- [**REST API Reference**](docs/API_REFERENCE.md): Detailed API endpoint documentation with parameters and JSON payloads.
- [**Setup & Contribution Guide**](docs/SETUP_GUIDE.md): Step-by-step local installation, Google Cloud setup, and troubleshooting.

---

## Available Scripts

Inside `SourceCode/`:

- `npm run dev`: Starts the Next.js development server with hot-reloading.
- `npm run build`: Compiles the application for production.
- `npm run start`: Starts the compiled production server.
- `npm run lint`: Runs Biome code checks for lint errors.
- `npm run format`: Formats source files using Biome.

---

## Technology Stack

- **Framework**: [Next.js](https://nextjs.org/) 16 (App Router)
- **Frontend UI**: [React](https://react.dev/) 19 & [Tailwind CSS](https://tailwindcss.com/) v4
- **Language**: [TypeScript](https://www.typescriptlang.org/)
- **Database & ORM**: [PostgreSQL](https://www.postgresql.org/) & [Prisma ORM](https://www.prisma.io/)
- **Authentication**: [Auth.js / NextAuth](https://authjs.dev/)
- **Icons**: [Lucide React](https://lucide.dev/)
- **Linter & Formatter**: [Biome](https://biomejs.dev/)
- **Link Security**: [Google Safe Browsing API](https://developers.google.com/safe-browsing)

---

## License & Credits

Created by the Coding Club, National Institute Of Technology Andhra Pradesh. Check [LICENSE](LICENSE) for more information.
