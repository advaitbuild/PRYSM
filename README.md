# PRYSM — Personal Command Centre

A responsive personal command centre for tasks, projects, notes, expenses, planning and focused work.

## Features
- Overview dashboard, tasks, projects, notes, expenses, calendar and focus timer
- Email/password authentication through Supabase (Google login is not required)
- Per-user cloud workspace sync with Supabase Row Level Security
- Local browser persistence when Supabase is not configured
- Installable PWA foundation and responsive dark interface

## Deploy
Import this repository into Vercel. Add these environment variables in Project → Settings → Environment Variables:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Then redeploy. In Supabase SQL Editor, run the complete `supabase/schema.sql` file. In Supabase Authentication settings, configure the Site URL to your Vercel domain and add that domain to the allowed redirect URLs.

## Local development
```bash
npm install
npm run dev
``

## Data and security
When Supabase is configured, PRYSM requires sign-in and syncs the workspace JSON document to the authenticated user's row. Row Level Security restricts each row to its owner. Without Supabase environment variables, the dashboard uses localStorage on the current browser only. Never expose a Supabase service-role key in client-side code or commit secrets.

Google services, AI, push notifications and banking integrations are not enabled. Google account connection is optional and not needed for the app.

## Stack
Next.js 15 · React 19 · TypeScript · Tailwind CSS 4 · Supabase · Lucide icons
