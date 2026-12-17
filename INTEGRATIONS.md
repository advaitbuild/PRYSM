# PRYSM integrations

## Implemented
- Supabase email/password sign-in and sign-up at `/login`.
- Authenticated workspace loading and automatic cloud saves using the Supabase browser client.
- Row Level Security on the workspace state table; each user can access only their own row.
- Local browser persistence is retained as a fallback when Supabase is not configured, and existing local data is preserved for the first cloud sync.
- PWA metadata, icon, service worker and offline fallback.

## Required setup
1. In Vercel, add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` from Supabase Project Settings → API.
2. Redeploy the Vercel project after saving environment variables.
3. Run the complete `supabase/schema.sql` script in Supabase SQL Editor.
4. In Supabase Authentication → URL Configuration, set the Site URL to the deployed Vercel URL and add the Vercel URL to Redirect URLs.
5. Open PRYSM, create an account using email/password, and sign in. Google account connection is not required.

If email confirmation is enabled in Supabase Auth, confirm the signup email before signing in.

## Security notes
- The browser uses only the Supabase public anon key. Never expose the Supabase service-role key in client code or a `NEXT_PUBLIC_*` variable.
- RLS restricts the `workspace_state` row to `auth.uid() = user_id`.
- Never commit `.env.local` or real credentials.
- AI APIs, Google OAuth, banking connections and push delivery are intentionally disabled/not implemented.
- The dashboard syncs a single JSON workspace record per user. Individual relational tables remain available for a future normalized migration.
