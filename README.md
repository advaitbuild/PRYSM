# PRYSM — Personal Command Centre

A responsive personal command centre for tasks, projects, notes, expenses, planning and focused work.

## Product features
- Overview dashboard with workspace metrics
- Tasks: create, complete, delete, search and prioritise
- Projects: create and track progress
- Notes: create, edit and delete
- Finance: record expenses in INR
- Monthly calendar and focus timer
- Command palette (Ctrl/Cmd + K)
- AI assistant interface at `/assistant` with a server-side OpenAI-compatible API
- Installable PWA metadata, icon, offline shell cache and offline fallback
- Responsive dark interface

## Run locally
```bash
npm install
npm run dev
```
Open http://localhost:3000.

## Configuration
Copy `.env.example` to `.env.local` and add the credentials for the integrations you choose to activate. Never commit real secrets. The AI assistant requires `OPENAI_API_KEY`; without it, the API returns a clear configuration error.

## Cloud and external integrations
`supabase/schema.sql` provides the initial per-user database schema and row-level security policies. It is not yet wired into the app's localStorage data layer. Google OAuth, Calendar, Gmail, push notifications and compliant Indian bank aggregation still require provider credentials, secure token handling and authenticated integration routes. See [INTEGRATIONS.md](./INTEGRATIONS.md).

## Data status
The existing dashboard currently persists workspace entries in the current browser using localStorage. It does not yet sync across devices. The AI route works once a valid server-side provider key is configured. External account data is not fetched.

## Stack
Next.js 15 · React 19 · TypeScript · Tailwind CSS 4 · Lucide icons
