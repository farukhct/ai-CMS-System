# CMS-System — Court Management System

A full-stack court-office administration and registry platform built with **React 19**, **TypeScript**, **Vite 8**, **Tailwind CSS v4**, and **Express.js**, backed by persistent transactional server storage and multi-format reporting.

---

## Features

### Interface & Experience
- **Modern Admin Workspace:** TailwindAdmin-inspired cobalt design system (`#5D87FF` / `#4570EA`), collapsible left sidebar, mobile slide-over drawer, sticky header with global search, notifications popover, profile menu, and contextual page banners.
- **Split-Screen Authentication:** Clean `auth1`-style **Sign In**, **First-Run Super Admin Registration**, and **Forgot Password** recovery views with a custom court-registry illustration and working **Remember this device** option (remembers username/email only; never stores passwords).
- **Light & Dark Themes:** Persistent theme switcher across every page, modal, chart, toast, and authentication screen.
- **Uniform Registry Typography:** Consistent `Public Sans` (`14px`) across `CourtDairy`, `VolumnBook`, and `JusticeSchedule`, with tabular numerals (`tabular-nums`) for serial numbers, dates, and times.
- **Dual Confirmation Feedback:** Every add, update, and delete action displays both a **top-right notification toast** (with deduplication, repeat count badge, pause-on-hover/focus, warning/error accessibility semantics, and `toast.success/error/warning/info` helpers) and a **dismissible inline banner**.

### Application Modules
1. **Dashboard**
   - Soft-tinted live KPI summary cards wired to `/api/dashboard/summary`.
   - Registry Updates rounded bar chart, Registry Breakdown donut chart, and Recent Entries sparkline card.
   - Upcoming schedules/recent activity timeline and tabbed recent registry records table.
2. **CourtDairy**
   - Full CRUD with server-generated serial numbers (default prefix `CD`).
   - **Multi-record batch entry** (up to **50 records per save**) with **Add Another Record**, **Duplicate**, and **Remove** controls, plus atomic bulk saving via `POST /api/court-dairy/bulk`.
   - `DD-MM-YYYY` date pickers (stored internally as ISO `YYYY-MM-DD`).
   - Duplicate record detection with explicit confirmation override.
   - Search, sorting, pagination, result & date-range filtering, detail view, and printable A4 records.
3. **VolumnBook**
   - Full CRUD tracking `Judgement Date`, `Draft Date`, `Final Date`, and `Dispatch Date` with progressive entry support (default prefix `VB`).
   - **Multi-record batch entry** (up to **50 records per save**) via `POST /api/volume-book/bulk`.
   - Status filter tabs (`Draft Pending`, `Final Pending`, `Sent`), justice-wise and result filtering, optional chronological date-sequence validation, sorting, pagination, and A4 printing.
4. **JusticeSchedule**
   - Full CRUD for court schedules, venues, descriptions, and remarks (default prefix `JS`).
   - **Multi-record batch entry** (up to **50 entries per save**) via `POST /api/justice-schedule/bulk`.
   - `All`, `Today`, `Upcoming`, and `Past` schedule tabs, `12h` / `24h` time display formatting, date-range filtering, sorting, pagination, and A4 printing.
5. **Reports**
   - Daily, monthly, yearly, case-wise, result-wise, justice-wise, draft-pending, final-pending, sent, weekly, and custom date-range reports.
   - Real server-side exports: **PDF** (`pdfkit`), **Excel (`.xlsx`)** (`exceljs`), **Word (`.docx`)** (`docx`), **CSV**, and direct **A4 Print**.
6. **Global Search**
   - Unified debounced search across `CourtDairy`, `VolumnBook`, and `JusticeSchedule` with exact/partial matching, module selector, date range, result, and justice filters.
7. **User Management & RBAC**
   - Role-based access control for `Super Admin`, `Administrator`, `Editor`, and `Viewer`.
   - Create/edit/deactivate/delete user accounts, reset passwords, and customize role permissions via an interactive permission matrix.
8. **Activity Logs**
   - Searchable, filterable audit trail capturing logins, logouts, CRUD operations, batch creates, imports, exports, backups, restores, resets, and settings changes with timestamps and IP addresses.
9. **Settings**
   - Court office name, division, and address (used on printed sheets and exported documents).
   - Time format (`12h` / `24h`), session expiration duration, customizable serial prefixes (`CD`, `VB`, `JS`), and optional VolumnBook date-sequence enforcement.
10. **Database Backup & Table Management**
    - Full database JSON snapshots: create, list history, download, delete, restore snapshot, and upload-and-restore JSON files (with automatic pre-restore safety backups).
    - **Table-Level Export / Import:** Export or import `CourtDairy`, `VolumnBook`, or `JusticeSchedule` individually in **JSON** or **CSV** format (**Append** or **Replace** modes).
    - **Table-Level Reset:** Reset an individual registry table or all registry tables with confirmation and automatic pre-reset safety snapshots (preserves user accounts, roles, settings, and activity logs).

---

## Prerequisites

- **Node.js** 18+ (LTS recommended)
- **npm** 9+ (or compatible package manager)

---

## Installation

1. **Clone or extract the repository:**
   ```bash
   git clone <repository-url>
   cd <project-folder>
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables (optional):**
   ```bash
   cp .env.example .env
   ```
   Edit `.env` if you want to customize the data directory, session secret, or pre-seed the initial Super Admin account.

4. **Start the development server:**
   ```bash
   npm run dev
   ```
   The Express API and Vite React frontend both run on **http://localhost:3000**.

---

## Production Build & Deployment

```bash
# Type-check the codebase
npm run lint

# Build frontend (dist/) and bundle Express server (server.js)
npm run build

# Start the production server on port 3000 (or process.env.PORT)
npm start
```

To remove generated build artifacts:
```bash
npm run clean
```

---

## Environment Variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `CMS_ADMIN_EMAIL` | No | — | Optional initial Super Admin email. If unset, the inline First-Run Setup screen is shown. |
| `CMS_ADMIN_USERNAME` | No | — | Optional initial Super Admin username. |
| `CMS_ADMIN_PASSWORD` | No | — | Optional initial Super Admin password (minimum 8 characters). |
| `CMS_SESSION_SECRET` | No | Random per boot | HMAC signing secret for session tokens. Set a stable secret in production so sessions survive restarts. |
| `CMS_DATA_DIR` | No | `./data` | Directory used for the transactional database file (`cms-db.json`) and snapshots (`backups/`). |
| `GEMINI_API_KEY` | No | — | Optional key configured in `.env.example` for server-side capabilities if enabled. |
| `APP_URL` | No | — | Hosted application URL when deployed. |

---

## Usage Guide

### 1. First-Run Setup & Sign In
- When no accounts exist and `CMS_ADMIN_*` variables are not set, the app opens directly on the **Create Super Admin Account** screen. Complete the form to claim the primary administrator role; setup locks automatically once created.
- Afterwards, sign in with your **Username or Email** and **Password**.
- Check **Remember this device** to save your username/email for faster sign-in on the same browser.
- Use **Forgot Password?** to log a recovery request for review in **User Management**.

### 2. Adding Single or Multiple Records
1. Open **CourtDairy**, **VolumnBook**, or **JusticeSchedule**.
2. Click the primary **Add** button to open the entry modal.
3. Fill in the first record.
4. Click **Add Another Record/Entry** or **Duplicate** to queue up to **50 entries** in the same modal, or **Remove** to drop a row.
5. Click **Save Record** (single) or **Save All (N)** (batch). The server assigns sequential serial numbers atomically, logs the activity, and returns an inline banner + toast listing the created count and serial numbers.
6. Editing an existing record remains single-record for safety.

### 3. Searching, Filtering & Printing
- Use the top header search bar or **Global Search** page to query across all three registries simultaneously.
- Use inline filter panels and status tabs inside each registry to narrow results by date range, result type, justice name, or schedule scope.
- Click the print icon on any record row or open **Reports** to generate printable A4 sheets and downloadable **PDF**, **Excel (`.xlsx`)**, **Word (`.docx`)**, or **CSV** files.

### 4. Managing Backups, Exports, Imports & Resets
- Navigate to **Database Backup**:
  - **Full Snapshots:** Create a manual snapshot, download a `.json` archive, restore from history, or upload a previously exported `.json` backup.
  - **Individual Tables:** Under `CourtDairy`, `VolumnBook`, or `JusticeSchedule`, choose **Export JSON/CSV**, **Import JSON/CSV** (Append or Replace), or **Reset Table**.
  - **Reset All Tables:** Clears all three court registries after confirmation while saving an automatic pre-reset snapshot and preserving users, roles, settings, and activity logs.

### 5. Users, Roles & Settings
- **User Management:** Add staff accounts, toggle active/inactive status, reset passwords, and configure granular module permissions per role.
- **Activity Logs:** Audit every action with filters by module, action type, user, or keyword.
- **Settings:** Customize court office header details, `12h`/`24h` time format, session lifetime, serial prefixes, and VolumnBook date-sequence enforcement.

---

## Roles & Permissions Overview

| Role | Typical Access |
| --- | --- |
| **Super Admin** | Full access including users, roles, settings, backups, resets, reports, and all registries. |
| **Administrator** | Operational management across registries, reports, logs, and configurable admin permissions. |
| **Editor** | Create, view, and update records in court registries and view reports per assigned matrix. |
| **Viewer** | Read-only access to permitted modules and views. |

Exact permissions can be inspected and modified in **User Management → Roles & Permissions**.

---

## Project Structure

```text
├── server.ts                  # Express API entry point, auth, bulk routes, backups, Vite middleware
├── server/
│   ├── reports.ts             # PDF, Excel (.xlsx), Word (.docx), and CSV generators
│   ├── security.ts            # Password hashing, session tokens, auth & RBAC middleware
│   ├── store.ts               # Transactional JSON store and snapshot backup engine
│   └── validators.ts          # Zod validation schemas and date-sequence checks
├── src/
│   ├── components/
│   │   ├── common/            # Modal, ConfirmDialog, ActionMessage, DateField, EmptyState, PrintDocument
│   │   └── layout/            # AppShell sidebar, header, search, notifications, profile menu
│   ├── context/               # AuthContext, ThemeContext, ToastContext
│   ├── pages/                 # Dashboard, CourtDairy, VolumnBook, JusticeSchedule, Reports, Search, Users, ActivityLogs, Settings, Backup, auth
│   ├── services/              # API fetch & download client helpers
│   └── shared/                # Shared TypeScript types, DD-MM-YYYY date helpers, CSV parser
├── data/                      # Runtime database & backup snapshots (created automatically)
├── .env.example               # Example environment configuration
├── skill.md                   # Engineering, design, and security skills summary
└── README.md                  # Documentation and setup guide
```

---

## REST API Summary

All endpoints except `/api/health`, `/api/auth/setup-status`, `/api/auth/setup`, `/api/auth/login`, and `/api/auth/forgot-password` require authentication and applicable role permissions.

| Group | Endpoints |
| --- | --- |
| **Health** | `GET /api/health` |
| **Auth** | `GET /api/auth/setup-status`, `POST /api/auth/setup`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/change-password`, `POST /api/auth/forgot-password` |
| **Dashboard** | `GET /api/dashboard/summary`, `GET /api/dashboard/recent-records`, `GET /api/dashboard/upcoming-schedules` |
| **CourtDairy** | `GET /api/court-dairy`, `GET /api/court-dairy/:id`, `POST /api/court-dairy`, `POST /api/court-dairy/bulk`, `PUT /api/court-dairy/:id`, `DELETE /api/court-dairy/:id`, `POST /api/court-dairy/import` |
| **VolumnBook** | `GET /api/volume-book`, `GET /api/volume-book/:id`, `POST /api/volume-book`, `POST /api/volume-book/bulk`, `PUT /api/volume-book/:id`, `DELETE /api/volume-book/:id`, `POST /api/volume-book/import` |
| **JusticeSchedule** | `GET /api/justice-schedule`, `GET /api/justice-schedule/:id`, `POST /api/justice-schedule`, `POST /api/justice-schedule/bulk`, `PUT /api/justice-schedule/:id`, `DELETE /api/justice-schedule/:id`, `POST /api/justice-schedule/import` |
| **Search & Reports** | `GET /api/search`, `GET /api/reports/:module`, `GET /api/reports/:module/export` |
| **Admin** | `GET/POST/PUT/DELETE /api/users`, `GET/PUT /api/roles`, `GET /api/activity-logs`, `GET/PUT /api/settings` |
| **Backups & Tables** | `GET/POST /api/backups`, `GET /api/backups/:id/download`, `POST /api/backups/:id/restore`, `POST /api/backups/upload-restore`, `DELETE /api/backups/:id`, `GET /api/backups/tables/:table/export`, `POST /api/backups/tables/:table/import`, `POST /api/backups/tables/:table/reset` |

---

## Troubleshooting

- **Port 3000 already in use:** Stop the existing process bound to port 3000 or set a different `PORT` environment variable when running `npm start`.
- **Signed out after server restart:** Set a persistent `CMS_SESSION_SECRET` value in `.env`.
- **Permission denied (`403`):** Check the user's assigned role permissions under **User Management → Roles & Permissions**.
- **Duplicate record warning (`409`):** `CourtDairy` and `VolumnBook` prevent accidental duplicate entries; confirm in the prompt if you intentionally want to save a duplicate.
- **Data reset recovery:** Every table reset or replace import automatically saves a snapshot inside `./data/backups/` (and appears in **Database Backup**).
