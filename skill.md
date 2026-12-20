# CMS-System Engineering & Design Skills

This document outlines the technical, design, security, and operational capabilities applied across **CMS-System (Court Management System)**.

## 1. Full-Stack Web Architecture
- **Frontend Stack:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide React icons, and Recharts data visualization.
- **Backend Stack:** Node.js with Express.js REST API (`server.ts`), modular server utilities (`server/store.ts`, `server/security.ts`, `server/validators.ts`, `server/reports.ts`), and single-port dev/production serving (`tsx server.ts` in development, bundled `server.js` + `dist/` in production).
- **Shared Contracts:** Centralized TypeScript types, date utilities (`DD-MM-YYYY` display with ISO `YYYY-MM-DD` storage), and CSV helpers shared between client and server.

## 2. UI/UX Design & Frontend Craft
- **Admin Dashboard Design:** Modern TailwindAdmin-inspired cobalt palette (`#5D87FF` / `#4570EA`), soft-tinted KPI cards, subtle surface elevation, hairline dividers, rounded bar and donut charts, activity timelines, and tabbed overview tables.
- **Split-Screen Authentication UX:** Responsive `auth1`-style login, first-run administrator registration, and account recovery views paired with a custom court-registry illustration and theme toggle.
- **Dual-Theme Support:** Full light and dark mode (`@custom-variant dark`) with harmonized neutral and navy surfaces (`#f6f8fb` / `#0b1120` canvas, `#ffffff` / `#11192c` cards) and verified contrast across forms, modals, tables, and popovers.
- **Typography & Scannability:** `Plus Jakarta Sans` for display headings, uniform `Public Sans` (`14px`) across all three court registries (`CourtDairy`, `VolumnBook`, `JusticeSchedule`), `IBM Plex Mono` for codes/IDs, and `tabular-nums` alignment for serial numbers, dates, and metrics.
- **Responsive Layout:** Collapsible desktop sidebar, slide-over mobile navigation drawer, horizontally scrollable data tables, and print-clean A4 layouts (`@media print`).

## 3. Forms, Batch Workflows & Feedback UX
- **Multi-Record Batch Entry:** Dynamic entry forms supporting up to **50 records per batch** across `CourtDairy`, `VolumnBook`, and `JusticeSchedule`, including **Add Another**, **Duplicate Row**, **Remove Row**, per-row validation, and atomic server-side saves.
- **Notification & Confirmation Architecture:** Accessible `ToastProvider` featuring scoped unique IDs, active-message deduplication with repeat counts, pause-on-hover and keyboard focus, `AlertTriangle` warning distinction, `role="alert"` / `role="status"` live regions, timer cleanup on dismiss/unmount, and imperative helpers (`toast.success`, `toast.error`, `toast.warning`, `toast.info`).
- **Inline Status Banners:** Dismissible `ActionMessage` banners displayed on registry pages alongside top-right toast notifications after add, update, and delete actions.
- **Safe Destructive Actions:** Custom accessible `ConfirmDialog` modals for deletions, table resets, and snapshot restores (never native browser alert/confirm popups).

## 4. Data Persistence, Backups & Recovery
- **Transactional Storage:** Atomic write-to-temp-and-rename persistence (`./data/cms-db.json`) with sequential server-side ID and serial-number generation (`CD`, `VB`, `JS` prefixes).
- **Backup & Restore:** Manual JSON snapshots, snapshot history listing, download, deletion, and uploaded JSON restore with automatic pre-restore safety backups.
- **Table-Level Data Management:** Export/import individual tables (`CourtDairy`, `VolumnBook`, `JusticeSchedule`) in **JSON** or **CSV** (append or replace modes), plus reset individual tables or all registry tables while preserving user accounts, roles, settings, and activity logs.

## 5. Server-Side Reporting & Print Output
- **Multi-Format Exports:** Real backend document generation using `pdfkit` (**PDF**), `exceljs` (**Excel `.xlsx`**), `docx` (**Word `.docx`**), and RFC-4180 **CSV**.
- **Comprehensive Report Views:** Daily, monthly, yearly, case-wise, result-wise, justice-wise, draft-pending, final-pending, sent, weekly, and custom date-range reports.
- **A4 Institutional Print Views:** Dedicated printable sheets for individual records, full registry tables, and generated reports.

## 6. Security, Validation & Access Control
- **Authentication & Sessions:** Hashed password storage, signed session tokens, configurable session expiration, optional environment-seeded admin, and one-time First-Run Super Admin setup that locks after completion.
- **Role-Based Access Control (RBAC):** Granular permission checks enforced on every API route and UI action for `Super Admin`, `Administrator`, `Editor`, and `Viewer` roles, with an editable permission matrix.
- **Hardening & Validation:** `helmet` security headers, `cors` configuration, `express-rate-limit` throttling (dedicated auth and API limiters), strict `zod` schema validation on single and bulk endpoints, duplicate-record conflict detection (`409`), and IP-stamped audit logging.

## 7. Code Quality & Verification
- **Static Typing & Builds:** Full TypeScript type verification (`tsc --noEmit`), Vite frontend bundling, and `esbuild` server bundling with clean zero-error builds.
- **Accessibility:** Semantic labels, keyboard `Escape` modal dismissal, focus-visible cobalt outlines, `prefers-reduced-motion` support, and proper ARIA live regions.
- **API Verification:** Live health and auth-enforcement verification against Express routes without mutating persistent user data.
