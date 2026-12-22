# CMS-System — Change & Update Log

All timestamps are shown in local time (`UTC-08:00`) in chronological sequence.

> **Maintenance Rule:** Always append every future code change, fix, or update to this file with the next sequence number, date, local time, affected files, and a brief summary.

---

### 1. Dashboard Visual & Responsiveness Update
- **Date & Time:** `2026-12-20 06:12:42 -08:00` (`14:12:42 UTC`)
- **Files Changed:** `src/pages/Dashboard/DashboardPage.tsx`
- **Summary:** Improved dashboard visual design and responsive layout across screen sizes while preserving existing functionality.

---

### 2. Removed "Add Another Record" Multi-Entry Section
- **Date & Time:** `2026-12-20` (between `06:12 -08:00` and `06:52 -08:00`; exact timestamp superseded by later edits to the same files)
- **Files Changed:**
  - `src/pages/CourtDairy/CourtDairyPage.tsx`
  - `src/pages/VolumnBook/VolumnBookPage.tsx`
  - `src/pages/JusticeSchedule/JusticeSchedulePage.tsx`
- **Summary:** Removed the multi-row batch entry UI ("Add Another Record" / "Add Another Entry"), duplicate/remove row controls, multi-entry numbering headers, and batch save logic so each entry modal adds/edits a single record cleanly.

---

### 3. Local `DD-MM-YYYY` Date Format in Entry Forms
- **Date & Time:** `2026-12-20 06:52:10 -08:00` (`14:52:10 UTC`)
- **Files Changed:** `src/components/common/DateField.tsx`
- **Summary:** Replaced the browser-locale `<input type="date">` inside entry forms with a numeric `DD-MM-YYYY` text input featuring progressive dash formatting, ISO/DMY paste support, custom validation, and an overlaid native calendar picker button.

---

### 4. Login Page Full-Bleed Supreme Court Image & Logo Update
- **Date & Time:** `2026-12-20 07:36:48 -08:00` (`15:36:48 UTC`)
- **Files Changed:** `src/pages/auth/AuthPage.tsx`
- **Assets Used:**
  - `/assets/aistudio/supreme-court_5f006075.jpg` (left-side full-bleed background)
  - `/assets/aistudio/Logo_087b2dbc.jpg` (application emblem/logo on white badge)
- **Summary:** Set the Supreme Court photo to cover the entire left panel of the login page with readable light-on-photo gradient scrims and desktop/mobile brand lockups, and updated the logo image.

---

### 5. App Logo & Workspace Background Watermark
- **Date & Time:** `2026-12-20 08:05:58 -08:00` (`16:05:58 UTC`)
- **Files Changed:** `src/components/layout/AppShell.tsx`
- **Assets Used:**
  - `/assets/aistudio/Logo_087b2dbc.jpg` (sidebar logo)
  - `/assets/aistudio/hCTwatermark_b80a4d8a.jpg` (workspace background watermark)
- **Summary:** Updated the sidebar logo to the new emblem on a white badge and added the Supreme Court watermark background across the authenticated app workspace (excluded from the login page and printouts), using proper CSS stacking so modals remain above overlays.

---

### 6. Super Admin-Only Activity Log Deletion
- **Date & Time:** `2026-12-20 08:10:57 -08:00` (`16:10:57 UTC`)
- **Files Changed:**
  - `server.ts`
  - `src/pages/ActivityLogs/ActivityLogsPage.tsx`
- **Summary:** Added `DELETE /api/activity-logs/:id` and `DELETE /api/activity-logs` endpoints restricted strictly to `Super Admin` (`403` otherwise), and added per-row delete and "Clear All Logs" confirmation controls visible only to Super Admin users.

---

### 7. Court Registry Layout & Styling Refresh
- **Date & Time:** `2026-12-20 08:42:31 -08:00` (build & type-check verified)
- **Files Changed:**
  - `src/pages/CourtDairy/CourtDairyPage.tsx`
  - `src/pages/VolumnBook/VolumnBookPage.tsx`
  - `src/pages/JusticeSchedule/JusticeSchedulePage.tsx`
- **Summary:** Upgraded layout and styling across all three Court Registry modules with translucent toolbars, expandable inline filter drawers with active filter counts, segmented tabs, sortable column direction arrows, dossier-style view modals (including a 4-stage workflow strip in VolumnBook), skeleton loaders, upgraded pagination bars, and dedicated mobile stacked card list views.

---

### 8. Applied "Analytics & Printable Reports" Table Format to Court Registry
- **Date & Time:** `2026-12-20 09:03:45 -08:00` – `09:03:55 -08:00` (`17:03:45`–`17:03:55 UTC`)
- **Files Changed:**
  - `src/pages/CourtDairy/CourtDairyPage.tsx`
  - `src/pages/VolumnBook/VolumnBookPage.tsx`
  - `src/pages/JusticeSchedule/JusticeSchedulePage.tsx`
- **Summary:** Updated the desktop data tables in CourtDairy, VolumnBook, and JusticeSchedule to match the Reports table format: solid brand-blue header row (`bg-brand-600 text-white` with `border-brand-800` borders), crisp bordered grid cells (`border-collapse`), compact `text-xs` typography, alternating zebra-striped rows, top-aligned cell wrapping, and high-contrast white sort icons.

---

### 9. Fixed Report Print A4 Layout & Styling
- **Date & Time:** `2026-12-20 09:10:08 -08:00` (`17:10:08 UTC`)
- **Files Changed:**
  - `src/pages/Reports/ReportsPage.tsx`
  - `src/index.css`
- **Summary:** Replaced raw `window.print()` on the Reports page with a dedicated print handler featuring dark-mode-safe print typography, auto-landscape orientation for wide tables (`> 6` columns), repeating `<thead>` headers across pages, HTML-escaped report rendering, and `@media print` overrides preventing horizontal overflow clipping.

---

### 10. Fixed Preview Frame Print Warning & Added Standalone Printable Tab Fallback
- **Date & Time:** `2026-12-20 09:13:27 -08:00` (`17:13:27 UTC`)
- **Files Changed:** `src/pages/Reports/ReportsPage.tsx`
- **Summary:** Removed the preview-frame warning toast and updated `handlePrint` to call `window.print()` synchronously (preserving the user gesture) while automatically opening a clean, non-sandboxed A4 printable HTML `Blob` tab with its own Print A4 button and auto-print script whenever an embedded preview frame blocks browser printing.

---

### 11. Created Change Log (`Note.md`)
- **Date & Time:** `2026-12-20 09:21:16 -08:00`
- **Files Changed:** `Note.md` (new file)
- **Summary:** Added this chronological change and update log documenting all modifications with sequence numbers, dates, and local times.

---

### 12. Redesigned Calendar Interface (Falcon v3.26.0 Style)
- **Date & Time:** `2026-12-20 09:53:23 -08:00` (`17:53:23 UTC`)
- **Files Changed:** `src/components/common/RegistryCalendar.tsx`
- **Summary:** Replaced the split month-plus-sidebar calendar with a Falcon-inspired full-width single-card calendar featuring a 3-zone header toolbar (Add button / Today / optional date toggle on left, prev/period title/next in center, entry count and View Switcher dropdown on right), four interactive views (**Month View**, **Week View**, **Day View**, **List View**), top-right clickable day numbers, left-accent tinted event bars, grouped chronological agenda list, selected-day summary footer, double-click to add, and full dark mode + mobile responsiveness. All existing props and parent pages (`CourtDairyPage`, `JusticeSchedulePage`) remained untouched.

---

### 13. Database Backup: Auto Backup, Selected Location & Time
- **Date & Time:** `2026-12-21 07:53:06 -08:00` (`15:53:06 UTC`)
- **Files Changed:**
  - `src/shared/types.ts`
  - `server/validators.ts`
  - `server/store.ts`
  - `server.ts`
  - `src/pages/Backup/BackupPage.tsx`
- **Summary:** Added scheduled **Auto Backup** (enable/disable toggle, hourly/daily/weekly frequency, time-of-day selector with 12h/24h preview, day-of-week selector for weekly schedules, retention limit rotating oldest automatic snapshots without deleting manual or safety snapshots, manual **Run Now** trigger, next/last run status, and activity logging) and **Selected Location** support allowing presets or safe custom subfolders inside `data/backups` (up to 3 levels deep, with path traversal and symlink protection). Added a **Location** column to the snapshot history table and protected all new backup configuration and run endpoints with authentication, `backup.manage` permission checks, and server-side validation.

---

### 14. Auto Backup to User's Local Drive
- **Date & Time:** `2026-12-21 08:06:30 -08:00` (`16:06:30 UTC`)
- **Files Changed:**
  - `server/store.ts`
  - `server.ts`
  - `src/services/api.ts`
  - `src/utils/localAutoBackup.ts` (new file)
  - `src/App.tsx`
  - `src/pages/Backup/BackupPage.tsx`
- **Summary:** Added **Auto Backup to Local Drive** so authorized users can save scheduled database backups directly to a chosen folder on their computer (via the browser File System Access API with IndexedDB folder persistence, **Reconnect** button, automatic rotation of oldest `cms-local-backup-*.json` files, and clear embedded-frame new-tab link) or fall back to **Browser Downloads Folder** auto-download mode for unsupported browsers and preview frames. Added `GET /api/backups/export-live` (reusing the exact backup snapshot format without cluttering server storage), mounted a lightweight 30-second background runner for signed-in users with `backup.manage` permission, and added the **Auto Backup to Local Drive** configuration panel on the Backup page.


---

### 15. CoreUI-Style Interactive Date Picker (`DateField`)
- **Date & Time:** `2026-12-21 08:55:15 -08:00` (`16:55:15 UTC`)
- **Files Changed:** `src/components/common/DateField.tsx`
- **Summary:** Upgraded `DateField` from the hidden native date input to a CoreUI `CDatePicker`-style interactive calendar popover built with React and Tailwind CSS (avoiding the commercial `@coreui/react-pro` dependency and CSS conflicts). Features a left calendar toggle button, clear (`×`) button, **days / months / years** drill-down views with `<<` `<` `>` `>>` navigation, locale-aware labels (`locale` prop defaulting to `en-US`), **Today** and **Clear** footer actions, smart viewport-aware portal rendering so popovers are never clipped inside modals, `Escape` handling, and preserved `DD-MM-YYYY` numeric input and paste support (including `YYYY/M/D` formats).
---

### 16. Upgraded Modal Size, Visual Styling & Animations
- **Date & Time:** `2026-12-21 09:09:30 -08:00` (`17:09:30 UTC`)
- **Files Changed:**
  - `src/index.css`
  - `src/components/common/Modal.tsx`
- **Summary:** Upgraded the shared `Modal` component across the app to be larger and more spacious (automatically scaling each size preset one comfortable step wider with `max-h-[92vh]` and roomier header/body/footer padding), polished visually (top brand-to-cyan gradient accent bar, frosted backdrop blur, elevated shadow, refined dark-mode depth, larger display title, and hover-rotating close button), and added smooth enter/exit animations (backdrop fade, spring-eased panel scale/rise, and subtle body fade-in while respecting `prefers-reduced-motion`).
---

### 17. Dashboard Redesign (Falcon v3.26.0 Widgets Style)
- **Date & Time:** `2026-12-21 09:16:25 -08:00` (`17:16:25 UTC`)
- **Files Changed:** `src/pages/Dashboard/DashboardPage.tsx`
- **Summary:** Redesigned the Dashboard page to match the Falcon v3.26.0 Widgets aesthetic while keeping all live API data, permissions, and interactive controls intact. Features a crisp greeting header card, 4 signature KPI stat widgets with subtle corner graphics and direct module links, a 4-column mini-chart & progress widget row (Monthly Volume mini bar chart, Recent Entries area sparkline, Registry Mix mini donut, and VolumnBook Workflow dual progress), Falcon-style `#f9fafd` / dark-navy card headers and footers across the Registry Activity Trend chart, Case Result Distribution bars, mini calendar date-tile **Upcoming Hearings** / **Recent Activity** feed, and tabbed **Recent Registry Records** table + mobile card list.
---

### 18. Dashboard Label Update ("Upcoming Schedule")
- **Date & Time:** `2026-12-21 09:26:12 -08:00` (`17:26:12 UTC`)
- **Files Changed:** `src/pages/Dashboard/DashboardPage.tsx`
- **Summary:** Replaced the Dashboard widget heading `"Upcoming Hearings"` with `"Upcoming Schedule"`.
---

### 19. Replaced "Sent Date" with "Dispatch Date"
- **Date & Time:** `2026-12-21 09:53:00 -08:00` (`17:53:00 UTC`)
- **Files Changed:**
  - `src/pages/VolumnBook/VolumnBookPage.tsx`
  - `src/pages/Settings/SettingsPage.tsx`
  - `src/pages/Backup/BackupPage.tsx`
  - `server.ts`
  - `README.md`
- **Summary:** Replaced all user-facing `"Sent Date"` labels, table/export headers, validation messages, CSV column hints, and documentation with `"Dispatch Date"`, while keeping internal `sentDate` data keys unchanged and accepting both `"Dispatch Date"` and `"Sent Date"` on CSV import for backward compatibility with older exports.
---

### 20. Renamed "Sent" Button to "Dispatch"
- **Date & Time:** `2026-12-21 09:56:40 -08:00` (`17:56:40 UTC`)
- **Files Changed:** `src/pages/VolumnBook/VolumnBookPage.tsx`
- **Summary:** Renamed the VolumnBook filter button label from `"Sent"` to `"Dispatch"` while keeping the underlying filter key (`'sent'`) unchanged.
---

### 21. Added "Complete" Filter Button in VolumnBook
- **Date & Time:** `2026-12-21 10:00:40 -08:00` (`18:00:40 UTC`)
- **Files Changed:**
  - `server.ts`
  - `src/pages/VolumnBook/VolumnBookPage.tsx`
- **Summary:** Added a working **"Complete"** filter button next to **"Dispatch"** in **VolumnBook**, backed by `status=complete` in `filterVolumeBook` to display only records that have all four workflow dates filled (Judgement Date, Draft Date, Final Date, and Dispatch Date).
---

### 22. Dashboard Sections: CourtDairy, Justice Schedule & VolumunBook
- **Date & Time:** `2026-12-22 07:05:30 -08:00` (`15:05:30 UTC`)
- **Files Changed:**
  - `src/shared/types.ts`
  - `server.ts`
  - `src/pages/Dashboard/DashboardPage.tsx`
- **Summary:** Extended `GET /api/dashboard/summary` with real-time counts for all three Dashboard sections (`courtDairyStats`, `justiceScheduleStats`, `volumeBookStats`) and added dedicated, responsive Falcon-style sections on the Dashboard: **CourtDairy** (Total Cases, Today's hearing, Tomorrow's hearing, Upcoming hearing, Overdue hearing, Pending Matters, Disposed/ Decided), **Justice Schedule** (Total Schedules, Today's Schedule, Upcoming Schedule), and **VolumunBook** (Total Records, Total Judgement, Total Draft, Total Final, Total Dispatched, plus Workflow Pending Status row: Judgement Given, Awaiting Draft, Awaiting Final, Awaiting Dispatch, Completed Case). Every section header and metric card links directly to its corresponding module page to view the data.
---

### 23. Colorful & Animated Dashboard Upgrade
- **Date & Time:** `2026-12-22 07:42:05 -08:00` (`15:42:05 UTC`)
- **Files Changed:**
  - `src/index.css`
  - `src/pages/Dashboard/DashboardPage.tsx`
- **Summary:** Upgraded the Dashboard with vibrant color gradients and smooth, reduced-motion-safe animations while preserving all live counts, labels, permissions, light/dark contrast, and navigation links. Added an animated gradient greeting banner with floating ambient orbs, colorful top gradient accent ribbons across every section and widget card, individually gradient-tinted metric tiles for **CourtDairy**, **Justice Schedule**, and **VolumunBook**, staggered fade-up entrances, floating corner arcs, animated count-up numbers (`AnimatedNumber`), growing gradient progress bars, interactive hover lifts/transitions, and enabled Recharts animations with richer gradient fills.
---

### 24. Featured Colorful & Animated Module Cards on Dashboard
- **Date & Time:** `2026-12-22 07:49:35 -08:00` (`15:49:35 UTC`)
- **Files Changed:**
  - `src/index.css`
  - `src/pages/Dashboard/DashboardPage.tsx`
- **Summary:** Added three prominent, colorful, animated summary cards—**CourtDairy**, **Justice Schedule**, and **VolumunBook**—in a responsive grid directly below the Dashboard greeting banner. Each card features an animated gradient background, floating translucent orbs, a diagonal hover sheen sweep (`.dash-card-sheen`), a rotating icon tile, animated count-up live totals and key responsive metrics, an animated progress bar, hover lift/glow, and a clear link to navigate directly to its related module data while keeping all existing detailed Dashboard sections intact.
---

### 25. Complete Court Diary, Justice Schedule & Volume Book Cards
- **Date & Time:** `2026-12-22 07:58:20 -08:00` (`15:58:20 UTC`)
- **Files Changed:** `src/pages/Dashboard/DashboardPage.tsx`
- **Summary:** Consolidated the Dashboard overview into three complete, colorful, animated cards—**Court Diary**, **Justice Schedule**, and **Volume Book**—removing the duplicate full-width breakdown sections and unused helper/arrays. Included every requested live responsive metric and exact label directly inside the cards: **Court Diary** (Total Cases, Today's hearing, Tomorrow's hearing, Upcoming hearing, Overdue hearing, Pending Matters, Disposed/Decided), **Justice Schedule** (Total Schedules, Today's Schedule, Upcoming Schedule), and **Volume Book** (Total Records, Total Judgement, Total Draft, Total Final, Total Dispatched, plus Workflow Pending Status: Judgment Given, Awaiting Draft, Awaiting Final, Awaiting Dispatch, Completed Case). Each card features animated gradients, floating orbs, hover sheen sweep, count-up values, progress bars, and a direct link to open its related module data.


## 26. Falcon v3.26.0 Support Desk Dashboard UI/UX Update
- **Date:** 2026-12-22
- **Time (UTC-08:00):** 08:33:00
- **Affected Files:** `src/pages/Dashboard/DashboardPage.tsx`, `Note.md`
- **Summary:** Updated the Dashboard UI/UX to follow the Falcon v3.26.0 Support Desk layout with crisp card-header/body/footer anatomy, subtle borders and shadows, a refined greeting and 3-column quick-KPI strip (`Total Records`, `Today's Desk`, `Last 7 Days`), official Falcon semantic accent colors (`#2C7BE5`, `#27BCFD`, `#00D27A`, `#F5803E`, `#E63757`), updated sparkline/analytics/queue/recent-records sections, and clean **Court Diary**, **Justice Schedule**, and **Volume Book** overview cards retaining all exact requested metrics, animations, light/dark mode support, and navigation links.
