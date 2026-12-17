# PRYSM integrations and activation

## Available in this commit
- AI chat UI at /assistant and a server-side OpenAI-compatible API at /api/ai.
- PWA manifest, installable app metadata, app icon, service-worker shell cache and offline fallback.
- Supabase schema for per-user tasks, projects, notes, expenses and integration credentials with row-level security.
- GitHub Actions build workflow.

## Required secrets and external setup
The AI route requires OPENAI_API_KEY. Set OPENAI_MODEL optionally. The key must be stored as a server-side deployment environment variable, never in client code.
The cloud schema is a database foundation, not a connected database yet. Create a Supabase project, run supabase/schema.sql, configure auth, then implement and test the authenticated data adapter before moving user data from localStorage.
Google Calendar and Gmail require a Google Cloud OAuth app, consent-screen configuration, verified redirect URI, scopes, secure per-user token storage and provider API routes. The environment placeholders are documented in .env.example; no Google credentials are included.
Browser push requires VAPID keys, a subscription endpoint and a server-side push sender. Bank-account aggregation in India requires a compliant Account Aggregator/regulated provider and user consent; PRYSM does not scrape bank logins or store banking passwords.

## Security
Never commit .env files or service-role/API secrets. Rotate any key that is accidentally exposed. Do not store OAuth refresh tokens in browser storage. Apply per-user authorization to every database query and API route before production use.
