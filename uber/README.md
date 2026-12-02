# Ridey — local rides with an AI copilot

Ridey is an Expo SDK 54 / React Native ride-booking app. Clerk handles sign-in, Neon Postgres stores profiles and rides, and Geoapify powers place search, country detection, route estimates, and local-currency quotes. Riders pay drivers directly by cash or mobile money after the trip; Ridey does not process payments.

## Ride lifecycle

- Onboarding lets an account choose rider or driver. Choosing driver is only intent; it does not grant approval.
- A driver submits legal and vehicle details plus identity, licence, and vehicle registration documents to private Cloudflare R2 storage.
- An administrator reviews documents and the application. Only approved drivers with current, approved latest documents can go online or receive requests.
- A rider selects pickup and destination, reviews the driving-route fare in the pickup country's configured currency, then requests the ride.
- An eligible nearby driver can accept atomically. Driver actions progress through arrival, trip start, and trip completion.
- After completion, the rider reports cash or mobile-money payment and the driver confirms receipt.

## Local setup

1. Install Node.js and npm, then run `npm install`.
2. Copy `.env.example` to `.env.local` and fill local values. Never commit `.env.local` or send secret values in chat.
3. Apply the Neon schema if it has not been applied: `npm run db:migrate:ride-flow`.
4. Start the app with `npx expo start --lan --go`. Open the QR with Expo Go while the phone and computer share the same Wi-Fi. If LAN routing times out, use `npx expo start --tunnel --go`; the phone then needs internet access but does not need to share the computer's Wi-Fi.
5. Use two separate Clerk accounts/devices to test rider and driver interactions. The driver account must be approved by an admin first.

### Environment variables

Required for normal ride requests:

- `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`
- `CLERK_SECRET_KEY`
- `DATABASE_URL`
- `EXPO_PUBLIC_GEOAPIFY_API_KEY`

The server can use `EXPO_PUBLIC_GEOAPIFY_API_KEY` for route and reverse-geocode calls during local testing. A server-only `GEOAPIFY_API_KEY` is recommended for production so those calls use a restricted key.

Required for local driver review:

- `ADMIN_CLERK_USER_IDS` — comma-separated Clerk user IDs allowed to review applications and set fare rates.

When running in development, documents can use private local storage under `.ridey-private/`; those files are ignored by Git. This fallback is only for local testing. Use test documents in the local preview.

Production driver document storage requires:

- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_BUCKET_NAME`

Optional AI provider settings: `AI_API_KEY`, `AI_API_URL`, `AI_MODEL`. The local rules-based copilot works without them. Keep provider credentials server-side.

## Required operational setup

- The active Neon GHS rate is a **local test preset**, not a current Uber tariff: GHS 1.60 base, GHS 0.66/km, GHS 0.19/min, and GHS 4.00 minimum. These are historical values published in Uber's [2019 Accra rate update](https://www.uber.com/gh/en/blog/weve-reduced-our-fares-by-10-in-accra/) and [2016 Ghana launch post](https://www.uber.com/gh/en/blog/accra-your-uberx-is-arriving/). Uber reported fare increases in [2022](https://www.uber.com/gh/en/blog/maximize-your-earnings-in-accra/) but did not publish a replacement per-kilometre/per-minute tariff there; its [current Accra guide](https://www.uber.com/global/en/r/cities/accra-greater-accra-gh/) says actual prices vary. Keep this preset for end-to-end testing only and set Ridey's own approved fares before real rides.
- An administrator cannot review their own driver application or documents. Use separate rider and driver accounts for the trip test; the existing allowlisted admin account reviews the driver.
- For production, create a private R2 bucket with public access disabled and configure its four values above.
- Add the reviewing administrator's Clerk user ID to `ADMIN_CLERK_USER_IDS`.
- Sign in as that administrator and configure realistic base, per-kilometre, per-minute, and minimum fares for each launch country in **Local fares**. Fare rates are business decisions; the app does not invent them.
- Follow local rules for driver eligibility, required documents, privacy, retention, and review before accepting real applications.

## Production boundary

Expo Go is a local preview; it is not a production backend. Expo Router API routes must be deployed to an HTTPS-capable server, and that server's origin must be configured in the Expo Router plugin at build time. Production also needs production Clerk settings, a server-only Geoapify key, configured private R2 storage, admin IDs, and launch-country fares. Foreground driver location updates work while the Driver Dashboard is open; background location and push notifications are not implemented.

## Verification

Run `npx tsc --noEmit` and `npx jest --runInBand` before sharing a build. The numbered SQL migrations under `database/migrations/` are additive and safe to re-run with the migration command above. They enforce one active ride per rider and per driver; each index migration checks for existing duplicates and aborts rather than changing ride records.
