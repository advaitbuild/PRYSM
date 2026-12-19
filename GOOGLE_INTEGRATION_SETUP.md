# PRYSM Google Workspace integration setup

Google sign-in identity linking remains separate from Google API access. The API integration uses incremental OAuth consent and stores the token bundle encrypted with AES-256-GCM. Tokens are never returned by the status endpoint or placed in browser storage.

## Google Cloud setup

1. Open Google Cloud Console and select the project used by PRYSM's OAuth consent screen.
2. Enable the Google Calendar API, Gmail API, Google Drive API, Google Tasks API, Google Sheets API, Google Docs API and People API.
3. Configure the OAuth consent screen, app name, support email, developer contact and privacy-policy URL.
4. Use the existing OAuth Web client if available, or create a Web application client.
5. Add this Authorized redirect URI: `https://yprysm.vercel.app/api/google/callback`.
6. Keep the existing Supabase callback URI too; it is still used for Google sign-in.
7. Add the service scopes listed in `lib/google-oauth.ts`. Sensitive/restricted scopes may require Google verification before public use.

## Vercel environment variables

Set these for Production (and Preview only if preview OAuth is required):

- `GOOGLE_CLIENT_ID`: OAuth Web client ID.
- `GOOGLE_CLIENT_SECRET`: OAuth Web client secret. Server-side only.
- `GOOGLE_REDIRECT_URI`: `https://yprysm.vercel.app/api/google/callback`.
- `GOOGLE_TOKEN_ENCRYPTION_KEY`: base64-encoded 32-byte random key. Generate with `openssl rand -base64 32`. Never commit it or expose it with a `NEXT_PUBLIC_` prefix.

## Supabase

The `google_connections` migration must be applied before enabling the connection flow. If it has not already been applied in your project, run `supabase/migrations/20261219_google_connections.sql` in the Supabase SQL Editor. Do not apply the same migration twice.

## Requested service scopes\n\nThe live Command Centre is available from the main sidebar at **Google Workspace** after the user connects their Google account.

- Calendar: event read/write.
- Gmail: read/modify and send.
- Drive: browse metadata and read-only file content (`drive.metadata.readonly`, `drive.readonly`, plus `drive.file`). Full Drive read access is a restricted scope and may require Google OAuth verification before public release.
- Tasks: read/write task lists and tasks.
- Sheets: read/write spreadsheets.
- Docs: read/write documents.
- Contacts: read-only.

The PRYSM Settings screen supports connecting all services together or adding access for an individual service. After granting new scopes, reconnect the relevant service so Google can refresh the stored consent. Google may require verification for sensitive or restricted scopes; in particular, full Drive read access can require restricted-scope verification and a security assessment before public release.
