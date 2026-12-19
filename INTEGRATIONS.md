# PRYSM integrations

## Authentication
- Email/password registration and sign-in with mandatory email verification.
- Google OAuth sign-in/sign-up using Supabase Auth.
- Existing authenticated users can link a Google identity from Settings.
- Supabase identity linking supports automatic linking for matching verified email addresses. Linking a different Google email to an existing account requires enabling Supabase manual identity linking (beta).
- Google identity linking currently requests only OpenID, email and basic profile scopes.

## Google data access roadmap
Google sign-in and Google service access are separate permissions. The current Google identity connection does not request Calendar, Gmail, Drive, Contacts or other Google data scopes. When a specific integration is implemented, PRYSM should request only the minimum read/write scopes needed for that feature, with clear consent and revocation controls. Do not store Google access or refresh tokens in browser storage or workspace JSON. A future Google API integration must use a server-side token vault with encryption and per-user ownership checks.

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
- No Google Calendar/Gmail/Drive API data access is enabled yet.
- No bank credentials or Google tokens are stored in workspace data.
