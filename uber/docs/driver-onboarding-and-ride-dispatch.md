# Ridey driver onboarding and ride lifecycle

Ridey is an Expo/React Native application using Clerk for identity and Neon Postgres for application data. Lovable is not part of this project's runtime or database setup.

## Implemented flow

1. During onboarding, the user chooses rider or driver. This is account intent only and never grants driver privileges.
2. Clerk verifies the account. The server reads the verified Clerk user ID and syncs the Ridey profile to Neon.
3. A driver enters their legal identity and vehicle details, uploads identity/licence/registration documents to private Cloudflare R2 storage, and submits the application.
4. An admin identified by server-only `ADMIN_CLERK_USER_IDS` reviews each document using short-lived signed links and approves, rejects, requests changes, or suspends the application. Decisions are audited. Only approved drivers with current required documents can go online.
5. Online drivers share fresh foreground GPS positions. Riders select pickup and destination, request a Geoapify route/fare quote in the pickup country's configured currency, review the quote, and request a ride.
6. Nearby approved drivers see the request and one can atomically accept it. The driver progresses through arrival, trip start, and completion; the rider sees those changes by polling.
7. After completion, the rider reports cash or mobile-money settlement. The driver confirms receipt. Ridey does not collect the fare.

## Neon schema

The additive schema is in `database/migrations/001_driver_ride_lifecycle.sql`. It was applied to the configured Neon database during implementation. Re-apply with `npm run db:migrate:ride-flow` if setting up a new database.

Existing Clerk user IDs remain the identity key. Driver intent and document status are separate from admin approval. A driver cannot set their own approval or online state directly from the client.

## Local configuration

The repo already has Clerk keys, `DATABASE_URL`, and a client Geoapify key configured locally. Do not commit `.env.local`.

Required to access admin review:

- `ADMIN_CLERK_USER_IDS` (comma-separated Clerk user IDs, never a client-side value)

For Expo Go development, documents use private local files under `.ridey-private/` when R2 is not configured. Those files are ignored by Git; use test documents for local checks. Production document storage requires `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET_NAME`. Configure the Cloudflare bucket as private with public access disabled.

Recommended: `GEOAPIFY_API_KEY` as a server-only copy of the Geoapify key. The server can currently use the existing public key while testing, but a server-only key keeps route and reverse-geocode calls out of the app bundle. Configure exact CORS origins if a web client will upload directly.

Fare quotes require an active country rate in the `fare_rates` table. An authorized admin can set country/currency and the per-kilometre, per-minute, base, and minimum fare in the app's fare settings. Rates are operating decisions and must be set by Ridey before requesting rides in each country.

## Mapping and release boundaries

Geoapify provides destination search/routing and local country detection for this prototype. Apple Maps handles driver navigation handoff. iOS maps render using the device's native map provider. Production navigation, background location, push notifications, and a secure hosted API origin are not included in the local Expo Go test flow.

The driver location loop runs while Driver Dashboard is open. The dispatch queue refreshes every five seconds. Test a rider and driver on separate devices and the same network; Expo Go API routes use the local development server. Production native apps need the API routes hosted over HTTPS and `expo-router` `origin` configured to that backend.

Driver document requirements vary by country. Confirm the exact licensing, insurance, inspection, retention, privacy, and review rules for Ridey's launch jurisdiction before accepting real applicants.
