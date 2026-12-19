# CMS-System — Court Management System

Full-stack court-office administration and registry platform built with React 19, Vite, Tailwind CSS v4, TypeScript, Express.js, and transactional persistent server storage.

## Modules

- **Dashboard**: Live KPI cards, monthly/yearly trends, result distribution chart, today's & upcoming schedules, recent records, and user activity feed. Starts cleanly at zero with no dummy data.
- **CourtDairy**: Full CRUD with server-generated serial numbers, DD-MM-YYYY date pickers (ISO `YYYY-MM-DD` storage), duplicate detection, sorting, date-range/result filtering, bulk CSV import/export, and printable A4 records & tables.
- **VolumnBook**: Full CRUD tracking Judgement, Draft, Final, and Sent dates with progressive entry support, status filter tabs (`Draft Pending`, `Final Pending`, `Sent`), justice-wise filtering, optional chronological validation, CSV import/export, and A4 printing.
- **JusticeSchedule**: Full CRUD with `All`, `Today`, `Upcoming`, and `Past` views, 12-hour/24-hour display setting, date-range filtering, CSV import/export, and A4 printable schedules.
- **Reports**: Daily, monthly, yearly, case-wise, result-wise, justice-wise, draft-pending, final-pending, sent, weekly, and date-range reports with real server-side **PDF**, **Excel (.xlsx)**, **Word (.docx)**, **CSV**, and direct A4 printing.
- **Global Search**: Unified debounced search across all three modules with exact/partial toggle and filters.
- **User Management & RBAC**: Role-based access control (`Super Admin`, `Administrator`, `Editor`, `Viewer`) with editable permission matrix, password resets, activation/deactivation, and audit logging.
- **Activity Logs**: Searchable, filterable trail of logins, CRUD operations, imports, exports, backups, restores, and configuration updates.
- **Settings**: Court office branding, time format (`12h`/`24h`), session expiration, serial number prefixes, and optional VolumnBook date-sequence enforcement.
- **Database Backup**: Manual snapshots, downloadable JSON backups, snapshot history, delete, upload restore, and automatic pre-restore safety backups.

## Environment Variables

Copy `.env.example` to `.env` if configuring optional server defaults:

- `CMS_ADMIN_EMAIL`, `CMS_ADMIN_USERNAME`, `CMS_ADMIN_PASSWORD`: Optional initial Super Admin account. When left unset, the app presents an inline First-Run Super Admin Setup screen that locks permanently once claimed.
- `CMS_SESSION_SECRET`: Optional HMAC signing secret for session tokens (if unset, a random secret is generated at startup).
- `CMS_DATA_DIR`: Optional directory for persistent data and backups (defaults to `./data`).

## Commands

- `npm run dev` — Start Express + Vite dev server on port 3000.
- `npm run build` — Build frontend bundle (`dist/`) and server bundle (`server.js`).
- `npm start` — Run production server.
- `npm run lint` — TypeScript check (`tsc --noEmit`).
