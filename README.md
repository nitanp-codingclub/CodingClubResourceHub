# Coding Club Resource Hub

A centralized Resource Hub for the Coding Club, NIT Andhra Pradesh.

The platform is intended to help Coding Club members discover, organize,
save, and access academic and project-related resources such as notes,
PDFs, documents, presentations, and useful external links.

## Project Overview

The Coding Club Resource Hub is being developed as a dedicated section
of the Coding Club website.

The platform is designed to provide:

-   Secure user authentication
-   Resource browsing and searching
-   Resource categorization using tags
-   Saved resources
-   Recently viewed resources
-   Resource creation and sharing
-   File and external-link based resources
-   Resource details and content viewing

## Current Pages

  ------------------------------------------------------------------------
  Page             Route               Description
  ---------------- ------------------- -----------------------------------
  Login            `/login`            User sign-in page

  Home             `/home`             Personalized resource dashboard

  Browse           `/browse`           Search and filter available
                                       resources

  Create Resource  `/create`           Create and share a resource

  Resource Detail  `/resource/[id]`    View a specific resource and its
                                       contents
  ------------------------------------------------------------------------

The root route (`/`) is also present and currently acts as the
application's entry point.

## Technology Stack

### Frontend

-   Next.js
-   React
-   TypeScript
-   CSS / CSS Modules
-   npm
-   NextAuth for authentication

### Backend

-   Node.js
-   Express
-   TypeScript
-   Prisma ORM

### Database

-   PostgreSQL
-   Prisma schema
-   SQL schema maintained in `DB/schema.sql`

## Project Structure

``` text
CodingClubResourceHub/
│
├── DB/
│   └── schema.sql
│
├── backend/
│   ├── prisma/
│   │   └── schema.prisma
│   │
│   ├── src/
│   │   ├── lib/
│   │   │   └── prisma.ts
│   │   │
│   │   ├── routes/
│   │   │   └── users.ts
│   │   │
│   │   └── index.ts
│   │
│   ├── .gitignore
│   ├── package.json
│   ├── package-lock.json
│   └── tsconfig.json
│
├── frontend/
│   │
│   ├── .agents/
│   │   └── skills/
│   │       └── prisma-composer/
│   │           └── SKILL.md
│   │
│   ├── public/
│   │   └── images/
│   │       └── coding-club-logo.png
│   │
│   ├── src/
│   │   │
│   │   ├── app/
│   │   │   ├── api/
│   │   │   │   └── auth/
│   │   │   │       └── [...nextauth]/
│   │   │   │           └── route.ts
│   │   │   │
│   │   │   ├── login/
│   │   │   │   ├── page.tsx
│   │   │   │   └── page.module.css
│   │   │   │
│   │   │   ├── home/
│   │   │   │   ├── page.tsx
│   │   │   │   ├── HomeContent.tsx
│   │   │   │   └── page.module.css
│   │   │   │
│   │   │   ├── browse/
│   │   │   │   └── page.tsx
│   │   │   │
│   │   │   ├── create/
│   │   │   │   ├── page.tsx
│   │   │   │   └── page.module.css
│   │   │   │
│   │   │   ├── resource/
│   │   │   │   └── [id]/
│   │   │   │       └── page.tsx
│   │   │   │
│   │   │   ├── favicon.ico
│   │   │   ├── globals.css
│   │   │   ├── layout.tsx
│   │   │   └── page.tsx
│   │   │
│   │   ├── components/
│   │   │   ├── layout/
│   │   │   │   ├── Footer.tsx
│   │   │   │   ├── Navbar.tsx
│   │   │   │   └── Navbar.module.css
│   │   │   │
│   │   │   ├── resources/
│   │   │   │   ├── FilterBar.tsx
│   │   │   │   ├── ResourceCard.tsx
│   │   │   │   ├── ResourceCard.module.css
│   │   │   │   ├── ResourceFileList.tsx
│   │   │   │   ├── ResourceGrid.tsx
│   │   │   │   ├── ResourceViewer.tsx
│   │   │   │   └── SearchBar.tsx
│   │   │   │
│   │   │   └── ui/
│   │   │       ├── Button.tsx
│   │   │       ├── Input.tsx
│   │   │       ├── Modal.tsx
│   │   │       └── Tag.tsx
│   │   │
│   │   ├── data/
│   │   │   └── mockResources.ts
│   │   │
│   │   ├── lib/
│   │   │   ├── api.ts
│   │   │   └── utils.ts
│   │   │
│   │   ├── types/
│   │   │   └── resource.ts
│   │   │
│   │   └── auth.ts
│   │
│   ├── .gitignore
│   ├── CLAUDE.md
│   ├── README.md
│   ├── biome.json
│   ├── next.config.ts
│   ├── package.json
│   ├── package-lock.json
│   ├── postcss.config.mjs
│   └── tsconfig.json
│
└── README.md
```

## Frontend Organization

### `src/app/`

Contains Next.js App Router pages and route handlers.

-   `login/` - authentication UI
-   `home/` - personalized home page
-   `browse/` - resource discovery and filtering
-   `create/` - resource creation
-   `resource/[id]/` - individual resource detail page
-   `api/auth/` - NextAuth route handler

### `src/components/layout/`

Shared layout components such as the navigation bar and footer.

### `src/components/resources/`

Reusable resource-related components including:

-   Resource cards
-   Resource grids
-   Search
-   Filters
-   Resource file lists
-   Resource viewer

### `src/components/ui/`

Generic reusable UI components such as buttons, inputs, modals, and
tags.

### `src/data/`

Temporary/static data used while backend functionality is being
developed.

### `src/lib/`

Shared frontend utilities and API communication.

### `src/types/`

TypeScript types and interfaces used across the frontend.

### `backend/`

Contains the server-side application, Prisma configuration, routes, and
database access logic.

### `DB/`

Contains database-related SQL/schema documentation.

## Development Notes

-   Keep `node_modules/` out of version control.
-   Keep environment files such as `.env` out of version control.
-   Reuse existing components before creating duplicates.
-   Keep shared UI components in `src/components/`.
-   Keep page-specific styles next to their page when using CSS Modules.
-   Keep resource data types in `src/types/`.
-   Keep API communication in `src/lib/`.
-   Use mock data only where real backend data is not yet available.
