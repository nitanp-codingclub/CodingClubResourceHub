# System Architecture

The **Coding Club Resource Hub** is a full-stack web application developed for the Coding Club of the **National Institute of Technology Andhra Pradesh (NIT Andhra Pradesh)**. The platform provides a centralized, secure space where students and club members can upload, categorize, discover, bookmark, and download project notes, academic materials, documents, presentations, and verified external learning links.

---

## 1. High-Level Architectural Overview

The application is structured as a full-stack **Next.js (App Router)** application backed by a **PostgreSQL** relational database accessed through **Prisma ORM**.

```mermaid
graph TD
    Client["Client Browser<br/>(React 19 / Modern CSS / Lucide Icons)"]

    subgraph NextJS["Next.js 16 Application (SourceCode)"]
        subgraph AppRouter["App Router (src/app)"]
            RSC["React Server Components<br/>(home, browse, resource, uploaded, saved)"]
            CC["Client Components<br/>(BrowseContent, EditResourceModal, etc.)"]
            API["API Route Handlers (/api/*)<br/>(resources, verify-link, auth, download)"]
        end

        subgraph CoreServices["Core Services & Helpers (src/lib)"]
            AuthService["Auth.js (NextAuth v5)<br/>Google OAuth (@student.nitandhra.ac.in)"]
            PrismaClient["Prisma ORM Client (src/lib/db.ts)"]
            StorageService["Local Storage & Safe Browsing<br/>(storage.ts, urlSafety.ts)"]
            ZipService["Streaming Zero-Dependency ZIP Writer<br/>(createStreamingZip / updateCrc32)"]
        end
    end

    subgraph ExternalServices["External Services & Datastores"]
        Postgres[("PostgreSQL Database<br/>(ResourceHubDB)")]
        DiskStorage[("Private Local Disk (storage/uploads)")]
        GoogleOAuth["Google Identity Services<br/>(OAuth 2.0)"]
        GoogleSafeBrowsing["Google Safe Browsing API v4"]
    end

    Client -->|HTTPS / HTTP| NextJS
    RSC -->|Direct Data Fetching| PrismaClient
    CC -->|Fetch / Mutations| API
    API --> PrismaClient
    API --> StorageService
    API --> ZipService
    AuthService --> GoogleOAuth
    AuthService --> PrismaClient
    PrismaClient --> Postgres
    StorageService --> DiskStorage
    StorageService --> GoogleSafeBrowsing
    ZipService --> DiskStorage
```

---

## 2. Technology Stack & Framework Choices

| Layer | Technology | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Framework** | Next.js (App Router) | `16.3.5` | React framework with hybrid SSR/RSC and API Route Handlers |
| **UI Library** | React | `19.2.8` | Component model with React Server Components support |
| **Language** | TypeScript | `^5` | Strict static typing across entire client and server code |
| **ORM** | Prisma ORM | `6.12.0` | Type-safe database client and schema definitions |
| **Database** | PostgreSQL | `14+` | Relational storage for users, folders, resources, tags, and metrics |
| **Authentication** | NextAuth.js (Auth.js) | `^5.0.0-beta.32` | Institutional Google OAuth 2.0 session and JWT management |
| **Styling** | Tailwind CSS v4 & CSS Modules | `^4` | Atomic CSS with CSS Modules for scoped component styling |
| **Icons** | Lucide React | `^1.59.0` | Consistent, accessible iconography |
| **Linter & Formatter** | Biome | `2.4.2` | Fast, unified linter and formatter |
| **Link Security** | Google Safe Browsing API | `v4` | Real-time threat detection for user-submitted URLs |

---

## 3. Frontend Architecture

The frontend follows the Next.js App Router paradigm, dividing views into **Server Components** for initial data fetching and **Client Components** for rich user interactivity.

### Server Components (`page.tsx`)
- Located in routes such as `/home`, `/browse`, `/resource/[id]`, `/uploaded`, `/saved`, and `/recently-viewed`.
- Execute securely on the Node.js server with direct access to Prisma ORM (`src/lib/queries.ts`) and user authentication (`auth()`).
- Fetch database records ahead of time, eliminating client-side loading waterfalls and improving First Contentful Paint (FCP).

### Client Components (`*Content.tsx`, Modals, SearchBars)
- Marked with `"use client"`.
- Handle dynamic client-side filtering, debounced search, modal states, tag selections, and optimistic bookmark toggles.
- Include interactive components:
  - `BrowseContent.tsx`: Real-time query matching, multi-tag filtering, file format filters (`pdf`, `doc`, `ppt`, `xls`, `txt`, `link`), and sorting (`latest`, `oldest`, `alphabetical`).
  - `EditResourceModal.tsx`: Owner-only modal for editing resource titles, re-tagging, appending or removing files, and managing external links.
  - `TagMultiSelect.tsx`: Accessible tag selection with custom creation capabilities.
  - `ThemeToggle.tsx`: Dark/light mode switcher leveraging the browser View Transitions API for radial clip-path animations.

### View Transitions & Theming Engine
- Supports light and dark modes controlled via `data-theme` and `.light-theme` attributes on the root HTML element.
- Employs a circular reveal transition using the native CSS `::view-transition` pseudo-elements (configured in `globals.css` and `src/lib/theme.ts`).

---

## 4. Backend & API Architecture

The backend consists of server-side Next.js Route Handlers (`src/app/api/**/route.ts`) and direct server query functions (`src/lib/queries.ts`).

### Modular Query Helpers (`src/lib/queries.ts`)
Encapsulates common database queries executed directly inside Server Components:
- `fetchAllResourcesFromDB()`: Retrieves all published resources formatted as `ResourceSummary` objects, including tags, file types, authors, and user bookmark status.
- `fetchSavedResourcesFromDB()`: Fetches resources marked as saved by the authenticated user.
- `fetchRecentlyViewedResourcesFromDB()`: Fetches history of resources viewed by the user, ordered by `viewed_at DESC`.
- `fetchUploadedResources()`: Fetches all resources uploaded by the logged-in user.

### REST API Endpoints
All client-to-server mutations are routed through standard Next.js route handlers:
- **`POST /api/resources`**: Handles `multipart/form-data` uploads for resource creation. Creates folder, resource records, tags (via upsert), local files, and external links in a single database transaction.
- **`GET /api/resources/[id]`**: Fetches resource details and automatically creates or updates the user's `recently_viewed` timestamp.
- **`PATCH /api/resources/[id]`**: Allows the resource owner to edit the resource title, sync tags, append new files, prune removed files, and update links within a database transaction.
- **`POST /api/resources/[id]/save`**: Toggles resource bookmarking (idempotent upsert or deletion in `saved_resources`).
- **`GET /api/resources/[id]/download`**: Generates and streams an in-memory ZIP package containing all attached files using a zero-dependency ZIP compiler.
- **`POST /api/verify-link`**: Proxy route for external URL verification using the Google Safe Browsing Threat Matches API.

---

## 5. Storage Strategy & File Management

Uploaded files are processed through `src/lib/storage.ts`:

1. **Local Disk Ingestion**:
   - Files uploaded via `multipart/form-data` are validated against an allowed extension list, magic-byte/text signatures, and per-file/batch size limits.
   - File names are sanitized: `path.basename(file.name).replace(/[^a-zA-Z0-9.-]/g, "_")`.
   - Stored outside `public/` in `storage/uploads/` with a UUID prefix (`<uuid>-<sanitized_name>`) to prevent direct unauthenticated static access.
   - Guarded against path traversal using `path.resolve` + trailing `path.sep` checks, and cleaned up automatically on transaction rollback, file removal, or resource deletion.

2. **Database Metadata**:
   - Stored in the `resource_files` table with original name, detected MIME/file type, byte size, and storage key (`<uuid>-<name>`), served via the authenticated `/api/files/[fileId]` route.

3. **Streaming Dynamic ZIP Packing (`src/app/api/resources/[id]/download/route.ts`)**:
   - Implements a pure Node.js `ReadableStream` ZIP generator (`createStreamingZip`, `updateCrc32`, and MS-DOS date/time formatting).
   - Eliminates third-party ZIP packages, resolves filename collisions with sequential numbering (`name (2).pdf`), verifies all files exist on disk, and streams the `.zip` archive with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.

---

## 6. Security & Authorization Architecture

### 1. Institutional Google OAuth Authentication
- Powered by NextAuth v5 (`src/auth.ts`).
- **Domain Gate**: Authentication callback strictly verifies `profile.email_verified === true` and exact domain membership (`student.nitandhra.ac.in`), re-validating the session against PostgreSQL on `session()`.
- **User Upserting**: Successfully authenticated users are automatically synced with the PostgreSQL `users` table. The student's roll number is automatically extracted from their institutional email prefix (`email.split("@")[0]`).

### 2. Owner-Level Authorization & Rate Limiting
- All resource read/download/file endpoints require an active authenticated session (`401 Unauthorized` otherwise).
- Operations that modify or delete resources (`PATCH` / `DELETE /api/resources/[id]`) verify `session.user.id === resource.uploaded_by` (or configured `ADMIN_EMAILS` moderators).
- State-changing, download, and link-verification routes enforce per-user rate limiting (`429 Too Many Requests`).

### 3. Google Safe Browsing Link Scanning
- External URLs are validated for `http://` / `https://` schemes and scanned server-side via Google Safe Browsing API v4 (`src/lib/urlSafety.ts`) during link verification, creation, and editing, persisting `verification_status` and `verified_at`.

