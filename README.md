# Coding Club Resource Hub

A centralized Resource Hub for the Coding Club, NIT Andhra Pradesh.

The platform is intended to help Coding Club members discover, organize, save,
and access academic and project-related resources such as notes, PDFs,
documents, presentations, and useful external links.

## Project Overview

The Coding Club Resource Hub is being developed as a dedicated section of the
Coding Club website.

The platform is designed to provide:

- Secure access for Coding Club members
- Resource browsing and searching
- Resource categorization using tags
- Saved resources
- Recently viewed resources
- Resource creation and sharing
- File and external-link based resources
- Resource details and content viewing

## Planned Pages

| Page | Description |
|------|-------------|
| Login | Entry page for users to sign in to the Resource Hub |
| Home | Personalized dashboard with saved and recently viewed resources |
| Browse | Search and filter resources by title, author, and tags |
| Create Resource | Interface for creating and sharing resources |
| Resource Viewer | Displays resource information and its associated content |

## Technology Stack

### Frontend

- Next.js
- React
- TypeScript
- CSS
- npm

### Backend

Backend implementation is currently under development.

### Database

Database design and implementation are currently under development.

## Project Structure

```text
CodingClubResourceHub/
│
├── frontend/
│   │
│   ├── src/
│   │   ├── app/
│   │   │   ├── login/
│   │   │   ├── home/
│   │   │   ├── browse/
│   │   │   ├── create/
│   │   │   └── resource/
│   │   │       └── [id]/
│   │   │
│   │   ├── components/
│   │   │   ├── layout/
│   │   │   ├── resources/
│   │   │   └── ui/
│   │   │
│   │   ├── lib/
│   │   └── types/
│   │
│   ├── public/
│   │   ├── images/
│   │   └── icons/
│   │
│   ├── package.json
│   ├── package-lock.json
│   ├── next.config.ts
│   └── tsconfig.json
│
└── README.md
