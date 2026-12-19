# PRYSM integrations

## Authentication
- Email/password registration and sign-in with mandatory email verification.
- Google OAuth sign-in/sign-up using Supabase Auth.
- Existing authenticated users can link a Google identity from Settings.
- Supabase identity linking supports automatic linking for matching verified email addresses. Linking a different Google email to an existing account requires enabling Supabase manual identity linking (beta).
- Google identity linking currently requests only OpenID, email and basic profile scopes.

## Google Workspace command centre

Google sign-in and Google service access are separate permissions. The Google Workspace connection uses a server-side encrypted token vault in Supabase, with per-user ownership checks. Open **Google Workspace** from the main sidebar (or Settings) to use:
- Calendar: upcoming events, create and edit.
- Gmail: read-only inbox access, search, read, compose and reply.
- Drive: browse, search and preview supported files.
- Tasks: browse lists, create tasks, complete and reopen tasks.
- Sheets and Docs: browse, preview content and open in Google.
- Contacts: browse, search and view contact details.

Google content is fetched on demand; PRYSM does not continuously sync all Google data in the background. Drive and Contacts are read-only in PRYSM. Calendar, Gmail and Tasks actions are limited to the actions exposed in the interface.

Never store Google access or refresh tokens in browser storage or workspace JSON. Tokens must remain encrypted server-side and scoped to the authenticated PRYSM user.

## Required setup
1. In Supabase Dashboard → Authentication → Sign In / Providers → Google, enable Google and add the OAuth Web Client ID and Client Secret.
2. In Google Cloud Console → Google Auth Platform → Clients, create a Web application OAuth client.
3. Add the Supabase callback URL shown on the Supabase Google provider page to the Google OAuth client's Authorized redirect URIs.
4. Add `https://yprysm.vercel.app/auth/callback` to Supabase Authentication → URL Configuration → Redirect URLs. Add the production site URL as the Site URL.
5. In Supabase Auth settings, enable **Allow manual linking of identity** if users should connect a Google account with a different email address to an existing PRYSM account.
6. Configure the Google OAuth consent screen branding, support email and privacy-policy links before public launch.

No Google Client Secret belongs in Vercel environment variables or frontend code; Supabase stores and handles the provider credentials. Do not commit OAuth credentials.

## Existing cloud integrations
- Supabase authenticated workspace storage and per-user RLS.
- PWA metadata, service worker and offline fallback.
- Google Workspace Command Centre with live Google API access, subject to the scopes the user grants.
- No bank credentials or Google tokens are stored in workspace data.
