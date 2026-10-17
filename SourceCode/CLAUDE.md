# Coding Club Resource Hub - Frontend Guidelines

## Project

This repository contains the frontend for the Coding Club Resource Hub of NIT Andhra Pradesh.

The platform allows Coding Club members to:

- Sign in using their NIT-AP Google account
- Browse resources
- Search and filter resources
- View resource details
- Save resources
- View recently viewed resources
- Create and upload resources
- Access uploaded files and external links

## Technology Stack

Use the existing stack:

- Next.js
- React
- TypeScript
- Next.js App Router
- CSS / existing styling system
- npm

This project uses **npm**.

Do NOT switch to:

- Bun
- pnpm
- Yarn

Do not create another lockfile. The project must use `package-lock.json`.

---

## Project Structure

The frontend follows this structure:

frontend/
├── public/
├── src/
│   ├── app/
│   │   ├── browse/
│   │   │   └── page.tsx
│   │   ├── create/
│   │   │   └── page.tsx
│   │   ├── home/
│   │   │   └── page.tsx
│   │   ├── login/
│   │   │   └── page.tsx
│   │   ├── resource/
│   │   │   └── [id]/
│   │   │       └── page.tsx
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components/
│   ├── lib/
│   └── types/
├── package.json
├── package-lock.json
├── tsconfig.json
├── next.config.ts
└── postcss.config.mjs

Do not unnecessarily change this architecture.

---

## Next.js Routing

Use the Next.js App Router.

Examples:

src/app/login/page.tsx → /login

src/app/browse/page.tsx → /browse

src/app/create/page.tsx → /create

src/app/resource/[id]/page.tsx → /resource/:id

Do not replace the App Router with the Pages Router.

---

## General Rules

### DO

- Use TypeScript.
- Use React components.
- Follow the existing Next.js App Router architecture.
- Reuse existing components.
- Keep components modular and reusable.
- Keep all UI responsive.
- Follow existing naming conventions.
- Keep code readable and maintainable.
- Use semantic HTML.
- Handle loading, empty and error states where appropriate.
- Preserve existing functionality.
- Check existing files before creating new files.
- Keep changes limited to the requested task.

### DO NOT

- Do not create a new Next.js project.
- Do not recreate the project structure.
- Do not migrate to another framework.
- Do not switch package managers.
- Do not unnecessarily install dependencies.
- Do not modify unrelated pages.
- Do not delete existing functionality without permission.
- Do not create duplicate components.
- Do not introduce unnecessary abstractions.
- Do not hard-code data that should come from an API.
- Do not implement fake authentication.
- Do not create fake backend APIs unless explicitly requested.

---

## Terminal Rules

IMPORTANT:

Do NOT run terminal commands unless explicitly requested by the user.

Do NOT automatically run:

- npm install
- npm update
- npm uninstall
- npm run build
- npm run dev
- npx commands
- git commands

If a command is necessary, tell the user the command instead of automatically executing it.

Do not install dependencies simply because they make implementation easier.

If a dependency is required:

1. Tell the user which package is required.
2. Explain why.
3. Wait for permission before installing it.

---

## Git Rules

Do not automatically:

- commit
- push
- create branches
- delete branches
- merge branches
- reset changes
- force push

Git operations must only be performed when explicitly requested.

---

## Components

Reusable components should be placed inside:

src/components/

Organize them by purpose when appropriate.

Example:

src/components/
├── layout/
│   ├── Navbar.tsx
│   └── Footer.tsx
├── resources/
│   ├── ResourceCard.tsx
│   ├── ResourceGrid.tsx
│   ├── SearchBar.tsx
│   ├── FilterBar.tsx
│   ├── ResourceFileList.tsx
│   └── ResourceViewer.tsx
└── ui/
    ├── Button.tsx
    ├── Input.tsx
    ├── Tag.tsx
    └── Modal.tsx

Do not create a separate component for every small piece of JSX.

---

## Pages

### Login

src/app/login/page.tsx

The login page should provide the Resource Hub login interface.

The intended authentication method is Google OAuth restricted to NIT-AP institutional accounts.

For UI work, implement the interface only unless authentication functionality is explicitly requested.

Do not create fake authentication.

### Home

src/app/home/page.tsx

The home page should provide:

- Welcome message
- Search entry point
- Saved Resources
- Recently Viewed resources
- Resource cards
- Navigation to browsing/search
- Create Resource entry point

### Browse

src/app/browse/page.tsx

Responsible for:

- Resource search
- Resource filtering
- Resource cards/grid
- Author/title/tag filtering
- Navigation to individual resources

### Create

src/app/create/page.tsx

Responsible for:

- Resource title
- Tags
- File uploads
- External links
- Resource submission

Do not implement backend storage unless explicitly requested.

### Resource Viewer

src/app/resource/[id]/page.tsx

Responsible for:

- Resource title
- Author/uploader
- Resource metadata
- Files belonging to the resource
- External links
- File preview where supported
- Save action
- Tags
- Resource information

---

## Responsive Design

Responsive design is a major requirement.

Every UI must work properly on:

- Large desktop monitors
- Laptops
- Tablets
- Mobile phones
- Small mobile screens

Do not design only for desktop screenshots.

Avoid:

- Fixed-width layouts
- Horizontal overflow
- Excessive absolute positioning
- Desktop-only navigation
- Unreadable text on small screens

Prefer:

- Flexbox
- CSS Grid
- Responsive breakpoints
- max-width
- Relative sizing
- Responsive typography
- Flexible containers
- Mobile navigation

Always consider small mobile screens when implementing UI.

---

## Visual Design

The Resource Hub should feel like a modern extension of the NIT Andhra Pradesh Coding Club website.

The design should be:

- Modern
- Clean
- Professional
- Developer-oriented
- Minimal
- Consistent

When screenshots or design references are provided, use them as the primary visual reference.

Match the intended:

- Layout
- Spacing
- Typography
- Colors
- Borders
- Shadows
- Icons
- Component hierarchy
- Responsive behavior

Do not reproduce screenshots using fixed pixel positioning.

The implementation must remain responsive.

---

## Existing Design System

Before creating new UI:

1. Inspect existing components.
2. Inspect globals.css.
3. Check whether an equivalent component already exists.
4. Reuse existing components/styles where appropriate.

Do not introduce a second design system unnecessarily.

Maintain consistency across:

- Login
- Home
- Browse
- Create Resource
- Resource Viewer

---

## Assets

Use assets from:

public/

when appropriate.

Do not download random external assets without permission.

If a required asset is missing, tell the user instead of silently introducing an unrelated asset.

---

## Accessibility

All interactive UI should be accessible.

Use:

- Semantic HTML
- Proper buttons
- Proper links
- Accessible labels
- Keyboard navigation
- Visible focus states
- Appropriate ARIA attributes
- Sufficient color contrast

Do not use a div as a button when a button should be used.

---

## Authentication

The intended authentication flow is:

Google OAuth
→ NIT-AP institutional email verification
→ Resource Hub access

Do not implement authentication unless explicitly requested.

Do not:

- hard-code users
- create fake login states
- store fake authentication tokens
- pretend authentication succeeded

---

## API / Backend

The frontend will eventually communicate with a backend.

Keep API-related functionality separate from UI components where practical.

API/helper functions should generally be placed in:

src/lib/

Do not put large amounts of API logic directly inside UI components.

Do not invent API endpoints unless explicitly requested.

If the API contract is unknown, use clearly identifiable mock data only when necessary for UI development.

---

## TypeScript

Use proper TypeScript types.

Shared domain types should generally be placed in:

src/types/

Avoid unnecessary use of:

any

Prefer explicit interfaces/types.

Do not duplicate the same type definitions across many files.

---

## Data Model

The planned database contains:

- Users
- Folders
- Resources
- ResourceFiles
- ExternalLinks
- Tags
- ResourceTags
- SavedResources
- RecentlyViewed

A Resource represents a collection/grouping of learning material.

A Resource may contain:

- One or more uploaded files
- One or more external links
- Tags
- Metadata
- An uploader
- A folder/category

Do not assume that a Resource contains only one file.

---

## Modifying Existing Code

Before modifying a file:

1. Read the existing implementation.
2. Understand what it currently does.
3. Preserve unrelated functionality.
4. Modify only what is necessary.

Do not replace an entire file when a smaller change is sufficient.

Do not remove existing functionality without explaining why.

---

## Ambiguous Requirements

If a requirement is unclear and the decision could significantly affect the architecture, ask the user before implementing it.

For small visual decisions, use reasonable judgment while remaining consistent with the existing design.

Do not make major architectural decisions silently.

---

## Completion Report

After making requested changes, report:

1. Files created.
2. Files modified.
3. What was changed.
4. Important design/architecture decisions.
5. Any required dependencies.
6. Any remaining work.

Do not automatically commit or push changes.

---

## Most Important Rule

The primary responsibility of this project is the frontend UI.

Prioritize:

- Clean UI
- Responsive design
- Reusable components
- Maintainable TypeScript
- Consistent design
- Correct Next.js architecture
- Good user experience

Do not unnecessarily expand the scope of a task.

When asked to implement a specific UI feature, implement that feature without restructuring unrelated parts of the project.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
