# REST API Reference

This document outlines the API endpoints provided by the **Coding Club Resource Hub** backend. All endpoints are hosted under `/api`.

---

## 1. Authentication & Security

- **Session Authentication**: Handled via HTTP-only session cookies managed by NextAuth (Auth.js v5).
- **Protected Endpoints**: Require a valid active session. Requests from unauthenticated clients return `401 Unauthorized`.
- **Resource Ownership**: Endpoints that mutate existing resources verify that the requesting user's ID matches the `uploaded_by` field. Violations return `403 Forbidden`.

---

## 2. Resource Management Endpoints

### 2.1 Create Resource
Creates a new resource with associated files, tags, and external links.

- **URL**: `/api/resources`
- **Method**: `POST`
- **Auth Required**: Yes
- **Content-Type**: `multipart/form-data`

#### Request Payload
| Field | Type | Description | Required |
| :--- | :--- | :--- | :--- |
| `title` | `string` | Title or folder name for the resource | Yes |
| `tags` | `string[]` | One or more tag strings (repeated field) | Optional |
| `links` | `string[]` | One or more valid external URLs (repeated field) | Optional |
| `files` | `File[]` | Binary file attachments | Optional |

> *Note*: At least one file or one link must be provided alongside the `title`.

#### Response `201 Created`
```json
{
  "message": "Resource created successfully",
  "data": {
    "resource_id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
    "folder_id": "c9bf9e57-1685-4c89-bafb-ff5af830be8a",
    "uploaded_by": "a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d",
    "created_at": "2026-11-05T10:30:00.000Z",
    "updated_at": "2026-11-05T10:30:00.000Z"
  }
}
```

#### Error Responses
- `400 Bad Request`: Missing title, or both files and links are omitted.
- `401 Unauthorized`: User is not authenticated.
- `500 Internal Server Error`: Server or database failure.

---

### 2.2 List Resources
Searches, filters, and paginates through published resources.

- **URL**: `/api/resources`
- **Method**: `GET`
- **Auth Required**: No (User ID is extracted if session is present to set `savedByCurrentUser`)

#### Query Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `search` | `string` | `""` | Search query matching titles, tags, or authors |
| `tags` | `string` | `""` | Comma-separated list of tag names to filter by |
| `sort` | `string` | `"latest"` | Sort order: `"latest"`, `"oldest"`, `"popular"` |
| `page` | `number` | `1` | Pagination page number |
| `limit` | `number` | `20` | Maximum number of items per page |

#### Response `200 OK`
```json
[
  {
    "id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
    "title": "Data Structures & Algorithms in C++",
    "author": "Aditya Verma",
    "authorAvatar": "https://lh3.googleusercontent.com/...",
    "fileTypes": ["pdf", "link"],
    "tags": ["dsa", "c++", "competitive-programming"],
    "savedByCurrentUser": true,
    "createdAt": "2026-11-05T10:30:00.000Z"
  }
]
```

---

### 2.3 Get Resource Detail
Retrieves the complete details of a specific resource, including all files, external links, and author info. Automatically logs an entry into the user's `recently_viewed` history if authenticated.

- **URL**: `/api/resources/:id`
- **Method**: `GET`
- **Auth Required**: Optional

#### Response `200 OK`
```json
{
  "id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  "title": "Operating Systems - Complete Lecture Slides",
  "uploader": {
    "id": "a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d",
    "name": "Jane Doe",
    "avatarUrl": "https://lh3.googleusercontent.com/..."
  },
  "uploaderId": "a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d",
  "author": "Jane Doe",
  "authorAvatar": "https://lh3.googleusercontent.com/...",
  "tags": ["os", "academics", "notes"],
  "files": [
    {
      "id": "3c4d5e6f-7a8b-9c0d-1e2f-3a4b5c6d7e8f",
      "name": "Unit-1-Process-Management.pdf",
      "size": 2450123,
      "type": "pdf",
      "storageKey": "/uploads/uuid-Unit-1-Process-Management.pdf",
      "url": "/uploads/uuid-Unit-1-Process-Management.pdf"
    }
  ],
  "links": [
    {
      "id": "7a8b9c0d-1e2f-3a4b-5c6d-7e8f9a0b1c2d",
      "url": "https://os-book.com",
      "title": "Silberschatz OS Official Companion"
    }
  ],
  "savedByCurrentUser": false,
  "createdAt": "2026-11-04T12:00:00.000Z"
}
```

#### Error Responses
- `404 Not Found`: Resource with specified ID does not exist.

---

### 2.4 Update Resource (Edit)
Modifies a resource's title, tags, links, and file attachments. Restricted to the resource owner.

- **URL**: `/api/resources/:id`
- **Method**: `PATCH`
- **Auth Required**: Yes (Must be owner)
- **Content-Type**: `multipart/form-data`

#### Request Payload
| Field | Type | Description |
| :--- | :--- | :--- |
| `title` | `string` | Updated title |
| `tags` | `string[]` | Updated tag list |
| `links` | `string[]` | JSON-stringified or raw link objects `{"url": "...", "title": "..."}` |
| `existingFileIds`| `string[]` | IDs of previous files to keep (omitted files are deleted) |
| `newFiles` | `File[]` | Newly added file attachments |

#### Response `200 OK`
```json
{
  "success": true
}
```

#### Error Responses
- `400 Bad Request`: Title is missing.
- `401 Unauthorized`: User is not signed in.
- `403 Forbidden`: User is not the owner of this resource.
- `404 Not Found`: Resource not found.

---

### 2.5 Toggle Saved Bookmark
Bookmarks or removes a bookmark for a resource for the currently logged-in user.

- **URL**: `/api/resources/:id/save`
- **Method**: `POST`
- **Auth Required**: Yes
- **Content-Type**: `application/json`

#### Request Body
```json
{
  "saved": true
}
```
*(Pass `false` to remove bookmark. Defaults to `true` if omitted).*

#### Response `200 OK`
```json
{
  "success": true,
  "saved": true
}
```

---

### 2.6 Download Resource as ZIP
Generates and streams an in-memory ZIP archive containing all file attachments for a resource.

- **URL**: `/api/resources/:id/download`
- **Method**: `GET`
- **Auth Required**: No

#### Response Headers
- `Content-Type: application/zip`
- `Content-Disposition: attachment; filename="<resource_title>.zip"`
- `Content-Length: <byte_count>`

#### Error Responses
- `404 Not Found`: Resource does not exist, or has no downloadable files.

---

## 3. User Dashboard & Collection Endpoints

### 3.1 Get Recently Viewed Resources
Fetches resources viewed by the current user ordered by most recently accessed.

- **URL**: `/api/resources/recent`
- **Method**: `GET`
- **Auth Required**: Yes

#### Response `200 OK`
Returns array of `ResourceSummary` objects sorted by `viewed_at DESC`.

---

### 3.2 Get Saved Resources
Fetches all resources bookmarked by the authenticated user.

- **URL**: `/api/resources/saved`
- **Method**: `GET`
- **Auth Required**: Yes

#### Response `200 OK`
Returns array of `ResourceSummary` objects sorted by `saved_at DESC`.

---

### 3.3 Get Uploaded Resources
Fetches resources created by the current user.

- **URL**: `/api/resources/uploaded`
- **Method**: `GET`
- **Auth Required**: Yes

#### Response `200 OK`
Returns array of `ResourceSummary` objects uploaded by the authenticated user.

---

## 4. Security & Verification Endpoints

### 4.1 Verify Link Safety
Verifies an external URL against Google Safe Browsing API v4.

- **URL**: `/api/verify-link`
- **Method**: `POST`
- **Auth Required**: No
- **Content-Type**: `application/json`

#### Request Body
```json
{
  "url": "https://github.com/nitandhra-coding-club"
}
```

#### Response `200 OK` (Safe URL)
```json
{
  "safe": true,
  "message": "URL verified as safe by Google Safe Browsing."
}
```

#### Response `200 OK` (Flagged / Unsafe URL)
```json
{
  "safe": false,
  "error": "This URL is flagged as unsafe by Google Safe Browsing (MALWARE)."
}
```

#### Error Responses
- `400 Bad Request`: Missing URL or non-HTTP/HTTPS protocol.

