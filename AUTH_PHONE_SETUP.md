# PRYSM account authentication

PRYSM uses email/password as its only sign-in method. A display name and email address are required at registration; a phone number is optional profile information and is not used for login or verification.

## Required Supabase configuration

1. Open the PRYSM project in Supabase Dashboard.
2. Go to **Authentication → Sign In / Providers → Email** and keep Email provider enabled.
3. Enable **Confirm email** so every new account must verify its email address before workspace access.
4. Configure the production site URL and allowed redirect URL `https://yprysm.vercel.app/auth/callback` (plus any required local development callback).
5. Configure sensible email link expiry and rate limits, and enable CAPTCHA before opening registration publicly.

Phone authentication and SMS provider configuration are not required. Do not enable Phone as a sign-in provider for this flow.

## Account behaviour

- Registration requires name, email, and password.
- Phone number is optional and stored only as unverified profile metadata (`user_metadata.phone`).
- Sign-in uses email and password only.
- New accounts must confirm their email before they can access the workspace.
- Protected routes check the authenticated user's `email_confirmed_at` value.
- Display names are stored in Supabase Auth user metadata as `full_name`.

No SMS is sent and no SMS-provider charges are incurred by this authentication flow.
