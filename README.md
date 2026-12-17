# PRYSM — Personal Command Centre

PRYSM is a responsive personal command centre for priorities, projects, notes, expenses, calendar planning and focused work.

## Included in this foundation
- Overview dashboard with live counts from your workspace data
- Task manager: create, complete, delete, search and prioritise tasks
- Projects: create projects and update progress
- Notes: create, edit and delete notes
- Finance: record and remove expenses in INR
- Calendar: monthly view with task indicators
- Focus mode: configurable 25/5/15-minute timer
- Command palette: press Ctrl/Cmd + K to navigate or create items
- Responsive dark UI for desktop and mobile
- Browser localStorage persistence

## Run
```bash
npm install
npm run dev
```
Open http://localhost:3000.

## Data and integration status
This version stores workspace data in the current browser using localStorage. It does not yet sync across devices or users. Authentication, cloud database, calendar/email integrations, notifications, external financial accounts and a real AI provider are not connected. Dashboard data is based on entries created in the app; no external account data is fetched.

## Stack
Next.js 15 · React 19 · TypeScript · Tailwind CSS 4 · Lucide icons
