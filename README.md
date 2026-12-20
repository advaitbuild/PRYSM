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

## Themes and home layout

PRYSM ships two classy themes, each in light and dark: **Ivory Editorial**
(warm ivory, serif display, muted plum) and **Ivory Sage & Brass** (warm
ivory, sage + brass; dark mode is warm charcoal with sage as a muted accent).
On first sign-in a chooser asks "Hey <name>, we have two themes. Which one
would you like to use?"; the choice is remembered in `localStorage`
(`prysm-theme-variant`, `prysm-theme`, `prysm-theme-chosen`) and can be
changed anytime from the avatar Appearance menu. No database change is
needed for theme persistence.

The home page adapts by time of day — **Subah** (morning plan), **Din**
(daytime focus), **Raat** (night review) — with a manual switch on Overview,
and **Customize home** lets each user show/hide and reorder the home
widgets. Both persist in `localStorage` (`prysm-home-mode`,
`prysm-home-layout`).
