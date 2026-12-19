# Account deletion

PRYSM account deletion is handled by the Supabase Edge Function
`delete-account`. The browser never receives the service-role key.

## Safety checks

- The function requires an authenticated Supabase access token.
- It resolves the account from that token on the server.
- All refresh-token sessions are revoked before account data is removed.
- The supplied confirmation name must exactly match the account's stored
  `full_name` / `name` metadata (or email when no name exists).
- The function removes the account's private Document Vault files, all
  account-owned PRYSM rows, and then the Supabase Auth user.
- The UI requires both an exact-name match and a separate acknowledgement
  checkbox before enabling the permanent action.

## Deployment requirement

The function source is in `supabase/functions/delete-account/index.ts`.
It uses the Edge Function runtime's `SUPABASE_URL` and
`SUPABASE_SERVICE_ROLE_KEY` environment variables. JWT verification remains
enabled in `supabase/config.toml`.

The function must be deployed to the linked Supabase project before the UI
action can complete. Until then, the UI reports a clear failure and does not
pretend the account was deleted.

Deploy only as part of an explicitly authorised release:

```bash
supabase functions deploy delete-account --project-ref qtezdbntmfpfpbvvctjk
```

No service-role key belongs in client code or a `NEXT_PUBLIC_` variable.
