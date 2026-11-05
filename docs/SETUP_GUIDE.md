# Local Development & Setup Guide

This guide walks you through setting up, configuring, and running the **Coding Club Resource Hub** locally for development or production deployment.

---

## 1. Prerequisites

Ensure you have the following installed on your machine:
- **Node.js**: `v20.x` or higher (`node -v`)
- **npm**: `v10.x` or higher (`npm -v`)
- **PostgreSQL**: `v14` or higher running locally or in Docker
- **Google Cloud Console Account**: For configuring Google OAuth 2.0 and Google Safe Browsing API

---

## 2. Repository Structure

All active application code is located inside the `SourceCode/` directory:

```text
CodingClubResourceHub/
├── SourceCode/           # Next.js 16 full-stack application
│   ├── src/              # Application source code
│   │   ├── app/          # App Router routes and API handlers
│   │   ├── components/   # UI and Resource React components
│   │   ├── lib/          # Database, storage, and utility helpers
│   │   └── types/        # TypeScript interfaces
│   ├── prisma/           # Prisma schema definition
│   ├── DBSchema/         # Raw SQL schema & migration scripts
│   ├── public/           # Static assets and uploads
│   └── package.json      # Dependencies and scripts
├── docs/                 # Complete architecture and API documentation
└── README.md             # Project landing page
```

---

## 3. Environment Variables Configuration

Navigate to the `SourceCode/` directory and configure the environment files.

```bash
cd SourceCode
```

Create `.env` (used by Prisma):
```env
# PostgreSQL connection string
DATABASE_URL="postgresql://postgres:your_password@localhost:5432/ResourceHubDB?schema=public"
```

Create `.env.local` (used by Next.js and NextAuth):
```env
# NextAuth / Auth.js configuration
AUTH_SECRET="generate-a-strong-secret-key-using-openssl-rand-hex-32"
NEXT_PUBLIC_APP_URL="http://localhost:3000"

# Google OAuth 2.0 Credentials
GOOGLE_CLIENT_ID="your-client-id.apps.googleusercontent.com"
GOOGLE_CLIENT_SECRET="your-client-secret"
GOOGLE_REDIRECT_URI="http://localhost:3000/api/auth/callback/google"

# Google Safe Browsing API Key (Optional in local dev, recommended for production)
GOOGLE_SAFE_BROWSING_API_KEY="your-google-safe-browsing-api-key"
NEXT_PUBLIC_GOOGLE_SAFE_BROWSING_API_KEY="your-google-safe-browsing-api-key"
```

> [!TIP]
> Generate a secure `AUTH_SECRET` in your terminal using:
> ```bash
> openssl rand -base64 32
> ```

---

## 4. Google Cloud Console Setup

### 4.1 Configuring Google OAuth 2.0
1. Go to the [Google Cloud Console](https://console.cloud.google.com/).
2. Create or select a Google Cloud project.
3. Configure the **OAuth Consent Screen**:
   - User Type: **Internal** (if deploying inside NIT Andhra Pradesh Google Workspace) or **External** with test users during development.
   - App Name: `Coding Club Resource Hub`.
   - Authorized Domains: Add your domain (e.g. `nitandhra.ac.in` and `localhost`).
4. Create **OAuth 2.0 Client IDs**:
   - Application Type: **Web application**.
   - **Authorized JavaScript origins**:
     - `http://localhost:3000`
   - **Authorized redirect URIs**:
     - `http://localhost:3000/api/auth/callback/google`
5. Copy the generated **Client ID** and **Client Secret** into your `.env.local`.

> [!IMPORTANT]
> The application strictly allows sign-ins from emails ending with `.nitandhra.ac.in`. During local testing with personal Google accounts, you may temporarily adjust the validation in `SourceCode/src/auth.ts`:
> ```ts
> const isValidDomain = email.endsWith(".nitandhra.ac.in"); // modify for local testing if needed
> ```

### 4.2 Configuring Google Safe Browsing API
1. In your Google Cloud project, navigate to **APIs & Services > Library**.
2. Search for **Google Safe Browsing API (v4)** and click **Enable**.
3. Navigate to **APIs & Services > Credentials** and generate an API key.
4. Copy the API key to `GOOGLE_SAFE_BROWSING_API_KEY` in `.env.local`.

---

## 5. Database Setup

### 5.1 Create Database in PostgreSQL
Connect to your local PostgreSQL instance:
```bash
psql -U postgres
```
Create the database:
```sql
CREATE DATABASE "ResourceHubDB";
\q
```

### 5.2 Initialize Schema via Prisma
Run from inside `SourceCode/`:
```bash
# 1. Install dependencies
npm install

# 2. Generate Prisma Client
npx prisma generate

# 3. Synchronize database schema with PostgreSQL
npx prisma db push
```

Alternatively, if you prefer raw SQL DDL, you can run:
```bash
psql -U postgres -d ResourceHubDB -f DBSchema/schema.sql
```

---

## 6. Running the Application

### Development Mode
Start the Next.js development server with hot-reload:
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### Production Build
To test the production build locally:
```bash
# 1. Build the Next.js application
npm run build

# 2. Start the production server
npm run start
```

---

## 7. Code Quality & Formatting

This project uses **Biome** for fast linting and formatting.

```bash
# Run linter checks
npm run lint

# Format code automatically
npm run format
```

---

## 8. Common Troubleshooting

### 1. `Unauthorised: Domain restricted to NIT Andhra Pradesh`
- **Cause**: Google Sign-in was attempted with a non-institutional email (e.g., standard `@gmail.com`).
- **Resolution**: Use your official `@*.nitandhra.ac.in` student or faculty account, or temporarily permit testing domains in `SourceCode/src/auth.ts`.

### 2. `PrismaClientInitializationError: Can't reach database server`
- **Cause**: PostgreSQL is not running or the `DATABASE_URL` credentials in `.env` are incorrect.
- **Resolution**: Check PostgreSQL service status (`sudo systemctl status postgresql` or verify Docker container) and verify database name, port (default `5432`), user, and password.

### 3. File Upload Errors / Permissions
- **Cause**: Missing write permissions for the `public/uploads/` directory.
- **Resolution**: Verify that the Node.js process has write permissions in `SourceCode/public/uploads`. The folder will be created automatically if missing.
