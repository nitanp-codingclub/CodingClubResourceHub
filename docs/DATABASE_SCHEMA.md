# Database Schema & Data Models

The database for the **Coding Club Resource Hub** is powered by **PostgreSQL** (`ResourceHubDB`) and managed via **Prisma ORM**.

---

## 1. Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    users ||--o{ resources : "uploads"
    users ||--o{ saved_resources : "saves"
    users ||--o{ recently_viewed : "views"
    folders ||--o{ resources : "contains"
    resources ||--o{ resource_files : "has"
    resources ||--o{ external_links : "includes"
    resources ||--o{ resource_tags : "tagged_with"
    tags ||--o{ resource_tags : "applied_to"
    resources ||--o{ saved_resources : "saved_by"
    resources ||--o{ recently_viewed : "viewed_by"

    users {
        uuid user_id PK
        varchar roll_number UK
        varchar name
        varchar email UK
        varchar oauth_provider
        text avatar_url
        timestamp created_at
    }

    folders {
        uuid folder_id PK
        varchar name
        timestamp created_at
    }

    resources {
        uuid resource_id PK
        varchar title "Optional backward-compatible column"
        uuid folder_id FK
        uuid uploaded_by FK
        timestamp created_at
        timestamp updated_at
    }

    resource_files {
        uuid file_id PK
        uuid resource_id FK
        varchar file_name
        varchar file_type
        bigint file_size
        text storage_key
        timestamp uploaded_at
    }

    external_links {
        uuid link_id PK
        uuid resource_id FK
        varchar title
        text url
        varchar verification_status
        timestamp verified_at
        timestamp created_at
    }

    tags {
        uuid tag_id PK
        varchar name UK
        timestamp created_at
    }

    resource_tags {
        uuid resource_id PK, FK
        uuid tag_id PK, FK
        timestamp assigned_at
    }

    saved_resources {
        uuid user_id PK, FK
        uuid resource_id PK, FK
        timestamp saved_at
    }

    recently_viewed {
        uuid user_id PK, FK
        uuid resource_id PK, FK
        timestamp viewed_at
    }
```

---

## 2. Table Specifications

### `users`
Stores student and club member profiles authenticated via Google OAuth.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `user_id` | `UUID` | `PRIMARY KEY`, Default `gen_random_uuid()` | Unique user identifier |
| `roll_number` | `VARCHAR` | `UNIQUE`, `NULLABLE` | Student roll number (derived from email username) |
| `name` | `VARCHAR` | `NOT NULL` | Full name provided by Google profile |
| `email` | `VARCHAR` | `UNIQUE`, `NOT NULL` | Institutional email (`@*.nitandhra.ac.in`) |
| `oauth_provider` | `VARCHAR` | `NULLABLE` | Identity provider name (e.g., `'google'`) |
| `avatar_url` | `TEXT` | `NULLABLE` | URL to Google profile picture |
| `created_at` | `TIMESTAMP` | Default `CURRENT_TIMESTAMP` | Account creation timestamp |

---

### `folders`
Represents named logical containers or title grouping for resources.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `folder_id` | `UUID` | `PRIMARY KEY`, Default `gen_random_uuid()` | Unique folder identifier |
| `name` | `VARCHAR` | `NOT NULL` | Folder or resource group title |
| `created_at` | `TIMESTAMP` | Default `CURRENT_TIMESTAMP` | Creation timestamp |

---

### `resources`
The central entity representing a shared bundle of files and/or external links.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `resource_id` | `UUID` | `PRIMARY KEY`, Default `gen_random_uuid()` | Unique resource identifier |
| `title` | `VARCHAR` | `NULLABLE` / Optional | Legacy backward-compatible title column (titles are canonically stored in `folders.name`) |
| `folder_id` | `UUID` | `FK` -> `folders(folder_id)` | Linked folder container (`ON DELETE CASCADE` in Prisma / `SET NULL` in SQL DDL) |
| `uploaded_by` | `UUID` | `NOT NULL`, `FK` -> `users(user_id)` | Owner/uploader ID (`ON DELETE CASCADE`) |
| `created_at` | `TIMESTAMP` | Default `CURRENT_TIMESTAMP` | Resource publication timestamp |
| `updated_at` | `TIMESTAMP` | Default `CURRENT_TIMESTAMP` | Last modified timestamp |

> [!NOTE]
> In the application data layer (`schema.prisma`), resource titles are stored in the linked `folders` model (`folders.name`). For backward compatibility with databases initialized via raw SQL (`schema.sql`), the backend dynamically checks `information_schema.columns` at runtime and populates the `title` column if present.

**Indexes:**
- `idx_resources_folder_id` ON `resources(folder_id)`
- `idx_resources_uploaded_by` ON `resources(uploaded_by)`

---

### `resource_files`
Stores metadata and disk paths for binary files uploaded to a resource (e.g. PDFs, Word documents, PowerPoint slides, spreadsheets, images).

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `file_id` | `UUID` | `PRIMARY KEY`, Default `gen_random_uuid()` | Unique file identifier |
| `resource_id` | `UUID` | `NOT NULL`, `FK` -> `resources(resource_id)` | Parent resource (`ON DELETE CASCADE`) |
| `file_name` | `VARCHAR` | `NOT NULL` | Original user-uploaded file name |
| `file_type` | `VARCHAR` | `NULLABLE` | MIME type or normalized extension (`pdf`, `doc`, etc.) |
| `file_size` | `BIGINT` | `NULLABLE` | File size in bytes |
| `storage_key` | `TEXT` | `NOT NULL` | Public access path (e.g., `/uploads/<uuid>-<name>`) |
| `uploaded_at` | `TIMESTAMP` | Default `CURRENT_TIMESTAMP` | Timestamp of upload |

**Indexes:**
- `idx_resource_files_resource_id` ON `resource_files(resource_id)`

---

### `external_links`
Stores verified external references, articles, repositories, or documentation links attached to a resource.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `link_id` | `UUID` | `PRIMARY KEY`, Default `gen_random_uuid()` | Unique link identifier |
| `resource_id` | `UUID` | `NOT NULL`, `FK` -> `resources(resource_id)` | Parent resource (`ON DELETE CASCADE`) |
| `title` | `VARCHAR` | `NULLABLE` | Friendly link label or title |
| `url` | `TEXT` | `NOT NULL` | Full external target URL |
| `verification_status`| `VARCHAR` | `NULLABLE` | Safe browsing verification status (e.g. `'safe'`) |
| `verified_at` | `TIMESTAMP` | `NULLABLE` | When the link was verified |
| `created_at` | `TIMESTAMP` | Default `CURRENT_TIMESTAMP` | Creation timestamp |

**Indexes:**
- `idx_external_links_resource_id` ON `external_links(resource_id)`

---

### `tags`
Normalized catalog of subject tags (e.g., `web-dev`, `python`, `dsa`, `os`, `ai-ml`).

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `tag_id` | `UUID` | `PRIMARY KEY`, Default `gen_random_uuid()` | Unique tag identifier |
| `name` | `VARCHAR` | `UNIQUE`, `NOT NULL` | Normalized lowercase tag name |
| `created_at` | `TIMESTAMP` | Default `CURRENT_TIMESTAMP` | Creation timestamp |

---

### `resource_tags`
Join table establishing a many-to-many relationship between `resources` and `tags`.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `resource_id` | `UUID` | `PRIMARY KEY (part 1)`, `FK` -> `resources(resource_id)` | Parent resource (`ON DELETE CASCADE`) |
| `tag_id` | `UUID` | `PRIMARY KEY (part 2)`, `FK` -> `tags(tag_id)` | Assigned tag (`ON DELETE CASCADE`) |
| `assigned_at` | `TIMESTAMP` | Default `CURRENT_TIMESTAMP` | Tag assignment timestamp |

---

### `saved_resources`
Tracks resources bookmarked/saved by users for quick reference on the Home dashboard.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `user_id` | `UUID` | `PRIMARY KEY (part 1)`, `FK` -> `users(user_id)` | User who saved the resource (`ON DELETE CASCADE`) |
| `resource_id` | `UUID` | `PRIMARY KEY (part 2)`, `FK` -> `resources(resource_id)` | Saved resource (`ON DELETE CASCADE`) |
| `saved_at` | `TIMESTAMP` | Default `CURRENT_TIMESTAMP` | Bookmark timestamp |

---

### `recently_viewed`
Maintains an audit trail of resources viewed by users to power the "Recently Viewed" section.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `user_id` | `UUID` | `PRIMARY KEY (part 1)`, `FK` -> `users(user_id)` | User who viewed the resource (`ON DELETE CASCADE`) |
| `resource_id` | `UUID` | `PRIMARY KEY (part 2)`, `FK` -> `resources(resource_id)` | Viewed resource (`ON DELETE CASCADE`) |
| `viewed_at` | `TIMESTAMP` | Default `CURRENT_TIMESTAMP` | Last view timestamp (updated via upsert) |

---

## 3. Database Initialization & Migration

The schema can be initialized in PostgreSQL either via SQL scripts or via Prisma CLI:

### Option A: Using Prisma DB Push
```bash
cd SourceCode
npx prisma generate
npx prisma db push
```

### Option B: Using SQL DDL File
Execute `SourceCode/DBSchema/schema.sql` against your PostgreSQL server (connects to default `postgres` database, creates `ResourceHubDB`, and builds tables):
```bash
psql -U postgres -d postgres -f SourceCode/DBSchema/schema.sql
```

