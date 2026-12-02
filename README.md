# Ridey

Ridey is an AI-assisted mobility platform for booking local rides. This repository contains the Expo mobile app and a companion web client. Riders can request a trip and track its progress; drivers apply for verification before accepting rides; administrators review driver documents and configure local fares.

## What Ridey includes

- Rider and driver experiences in one Expo app, with role choice during onboarding.
- Driver onboarding with identity, licence, and vehicle details, private document uploads, and admin approval before dispatch access.
- Destination search, route previews, vehicle selection, and fare estimates in the pickup area's configured currency.
- Ride dispatch from driver acceptance through pickup, trip completion, and live foreground location updates.
- Direct post-trip settlement between rider and driver by cash or mobile money; Ridey does not process payments.
- Ride Copilot for preference-aware trip planning, with an optional AI provider and a local rules-based fallback.
- A companion responsive web client in the repository root.

## Repository layout

| Path | Contents |
| --- | --- |
| `uber/` | Expo SDK 54 / React Native mobile app and its API routes |
| `uber/database/migrations/` | Additive PostgreSQL migrations for the mobile ride flow |
| `uber/docs/` | Local trip testing and driver onboarding guidance |
| `src/` | TanStack Start / React web client |

## Run the mobile app

Requirements: Node.js, npm, a Neon PostgreSQL database, and a Clerk development application.

```powershell
cd uber
npm ci
Copy-Item .env.example .env.local
```

Set the local configuration values in `uber/.env.local` (see [mobile setup](uber/README.md)). Apply the ride-flow schema if needed, then start Expo:

```powershell
npm run db:migrate:ride-flow
npx expo start --lan --go
```

Scan the QR code with Expo Go. For LAN preview, the phone and computer must be able to reach each other on the same Wi-Fi. A tunnel preview is available with `npx expo start --tunnel --go` when local network routing is blocked.

## Run the web client

From the repository root:

```sh
npm install
npm run dev
```

The root web app has its own environment and service configuration; see its deployment settings before connecting it to production data.

## Driver and ride testing

Use separate Clerk accounts for the administrator, driver, and rider. The admin reviews each required driver document before approving the application. Then the driver can go online, accept a rider request, mark arrival, start and complete the trip, and confirm the rider's cash or mobile-money payment report.

Follow the step-by-step [local ride test](uber/docs/local-ride-test.md). Use non-sensitive test documents during development.

## Configuration and security

The mobile app uses Clerk for authentication, Neon Postgres for application data, and Geoapify for place lookup and route estimates. Local driver-document testing can use private development storage; production requires private object storage and server-side credentials. The [mobile README](uber/README.md) lists required and optional environment variable names.

Never commit `.env`, `.env.local`, service credentials, private driver documents, or real identity information. Client-prefixed Expo variables are bundled into the app; keep secret keys and database credentials server-side.

## Current scope

Expo Go is for local development, not production hosting. Driver location updates are foreground-only, and push notifications/background tracking are not implemented. Configure and review launch-country fares before real rides; local test rates are not a live market-price feed.

## License

No open-source license has been added yet. All rights remain with the project owner unless a license is added.
