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

Typography is **Quiet Luxury** across both themes: Cormorant Garamond for
display titles and big numbers, Inter for UI/body, self-hosted via
Fontsource. One type scale with a 12px floor — `--fs-xs` 12, `--fs-sm` 13,
`--fs-md` 14, `--fs-lg` 16, `--fs-xl` 20, `--fs-2xl` 28 — and no text
renders smaller than `--fs-xs`.

The home page uses one fixed morning-plan layout (Needs you first, then
today's focus). **Settings → Home layout** lets each user show/hide and
reorder the home widgets; the layout persists in `localStorage`
(`prysm-home-layout`), shared between Settings and the Overview.

## Command palette and Calendar

`⌘K` is both search and a command palette (English UI; a few Hinglish
input aliases are still accepted silently): `expense 500 coffee`,
`task call Vaibhav tomorrow`, `note …`, `water 250`, `focus 25`,
`theme sage|dark|switch`, `go finance`.
Commands preview as the first row; Enter runs, arrows navigate, Esc closes.

**Calendar** is an Apple-Calendar-style month grid with a day agenda:
Google Calendar events, dated tasks and project deadlines as chips.
Select a date and use **Add event** (or double-click the date) to create a
real event in Google Calendar — title, date, optional times or all-day,
location and notes; events created here can be edited or deleted from the
agenda. Birthdays get no special section or form: birthday events already
in Google Calendar (and any previously saved local birthdays) simply
reflect as chips/agenda rows, deduped against each other. Local people
data still syncs in the workspace payload (`people`, additive and backward
compatible), and upcoming birthdays still appear quietly in the day
summary, a home strip (within 7 days), Reminders and the bell (within
30 days). Push notifications are planned next, not included yet.

## Premium pages

Focus, Water, Document Vault, Finance (and Financial Planning), Notes,
Goals & Habits and Reminders share one classy premium design system in
place — same sidebar sections, data and storage, restyled to match
Calendar/Music/Google Connect in both themes (A/F x light/dark), English
only. Focus has a timer ring with presets and today's stats; Water a
hydration vessel with quick-add and a weekly rhythm chart; the Vault
searchable, category-filtered document cards with expiry highlights;
Finance a balance hero, six-month spending chart, transactions and
budget progress; Notes editorial cards with pinning, search and
categories; Goals progress rings with habit streak week-dots; Reminders
grouped upcoming items with priority and an aligned quick-add bar
(creates a dated task). Nothing functional was removed.

## Music (YouTube)

The **Music** section (3rd in the sidebar) plays any song from YouTube inside
PRYSM (IFrame Player API, youtube-nocookie embeds) with a mini-player fixed
to the bottom of the screen across sections and scrolling. Search any
song, or import your own YouTube playlists. Queue, favourites,
imported playlists, last track, recently played, volume and the
"music with focus" toggle sync in the workspace payload (`music`,
additive and backward compatible).
Command palette: `music arijit singh`, `music lofi`, `music recommend`,
`music stop`, `music import <playlist link>`.

The **For you** recommendations section suggests songs from your
favourite/recent artists and imported playlists (popular starters when
there is no history yet), with mood chips (Bollywood, Punjabi, Lo-fi,
Focus, English, Classics) and a "Show more" refresh. Search shows
suggestions as you type and "More like this" related tracks under
results. Recommendation batches are cached for 6 hours (server memory +
workspace payload) so opening Music does not burn API quota.

In-app **search** and **playlist import** (the slim "Import your YouTube playlist"
import row at the end of the Music page adds a playlist's tracks to
the queue, favourites, or saves it as a
PRYSM playlist; up to 200 tracks, private/deleted/non-embeddable videos
skipped) need a free YouTube Data API v3 key, kept server-side: create a key
in Google Cloud Console (enable *YouTube Data API v3*), then add it in
Vercel → Project → Settings → Environment Variables as `YOUTUBE_API_KEY`
and redeploy. The routes (`app/api/youtube/search`,
`app/api/youtube/playlist`, `app/api/youtube/recommendations`) require
sign-in and never expose the key to the browser. Without the key,
search/import/recommendations stay off and the Music page explains the
setup; queue, favourites and imported playlists still play. Typing
suggestions (`app/api/youtube/suggest`) need no key.

## Audit batches (staged together, deploy on approval)

- Batch A: callback error codes, CSRF Origin guard, weather auth, signup
  password 8, vault opener, Gmail decode regex, profile regex, theme-flash
  script, delete-account CORS allowlist (needs separate Supabase deploy).
- Type scale: six tokens, 12px floor, B Quiet Luxury (Cormorant Garamond +
  Inter, self-hosted Fontsource) across both themes.
- Batch B: CSP enforced (was report-only) with violation reporting kept;
  Drive PDF preview uses a blob: URL (frame-src blob:).
- Motion/brand/spotlight/focus-ring/PWA/sidebar unification, privacy and
  offline pages theme-aware, Google Connect inline styles moved to classes.
- `app/globals.css` split into `app/styles/{foundation,shell,views,google-premium}.css`
  imported in the original cascade order — do not reorder the imports.

## Smooth & premium experience

Instant paint from a user-scoped local workspace cache (cleared on sign-out) with theme-coloured skeleton screens; stale-while-revalidate caching for Google home widgets, Calendar events and weather; lazy payment methods; code-split Music, Calendar, Google Connect, Finance and Vault views; optimistic actions with Undo; a quiet sync indicator; one calm motion scale (view transitions, staggered entrances, press feedback, animated tabular figures at medium size) with full `prefers-reduced-motion` support.

Keyboard shortcuts: `g` then a letter navigates (for example `g m` Music,
`g t` Tasks, `g s` Settings), `n` starts a new task, `/` focuses search,
`?` opens the shortcut list, `Esc` closes dialogs. Plain-key shortcuts never
fire while typing or with modifier keys; `⌘K` opens the command palette.
