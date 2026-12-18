# PRYSM phone authentication setup

PRYSM supports email/password registration and sign-in, plus phone/password registration and sign-in. New phone registrations are held at an OTP verification step before the workspace opens. The account display name is stored in Supabase Auth user metadata as `full_name`.

## Required Supabase configuration

The client flow is implemented, but phone verification will not send real SMS until the hosted Supabase project is configured:

1. Open the PRYSM project in Supabase Dashboard.
2. Go to **Authentication → Sign In / Providers → Phone** and enable Phone authentication.
3. Enable phone confirmations so newly registered numbers must verify their SMS code.
4. Configure a supported SMS provider (for example Twilio, Vonage, or Textlocal) and its credentials in the Supabase dashboard. Do not commit provider secrets to this repository or expose them as public environment variables.
5. Configure sensible OTP expiry and rate limits, and enable CAPTCHA protection before opening registration publicly.
6. For Indian numbers, confirm applicable TRAI DLT registration, sender ID, and template requirements with the SMS provider before production use.

Supabase's current setup guide: https://supabase.com/docs/guides/auth/phone-login

## Account behaviour

- Email registration continues to use email confirmation.
- Phone registration uses the phone number as the account identifier and requires SMS OTP verification.
- Existing email accounts continue to sign in with email and password.
- Phone accounts sign in with the verified phone number and password.
- Display names are captured during registration and shown in the workspace profile.

Do not switch on phone registration for production until the SMS provider has been configured and the end-to-end OTP flow has been tested with an authorized test number.
