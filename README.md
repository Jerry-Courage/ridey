# HaloRide AI

Build a complete, premium, responsive frontend for an AI-powered ride-hailing app (like a next-gen Uber with breakthrough AI capabilities). The frontend should feature all screens with rich interactive states, modern glassmorphic/dark-mode aesthetic, micro-animations, and clean modular code with well-structured mock data and service hooks so a backend can easily be plugged in later.

Key screens & flows to include:
1. Home / Map Dashboard:
   - Interactive map view (using Leaflet / Mapbox mock with animated driver pins, route drawing, and pickup radius).
   - Prominent quick actions, saved locations (Home, Work, Airport), and current location beacon.
   - Dual booking modes: Traditional search + 'AI Copilot' Conversational / Voice dispatch bar ('Book me a quiet ride to SFO with 2 bags arriving by 4:15 PM').

2. Ride Discovery & AI Price Predictor:
   - Vehicle tier selector (Eco, Comfort, AI SmartPool, Black VIP, XL) with transparent price breakdowns (Base, Driver share, Fuel, Platform fee).
   - 'AI Fare Forecaster & Smart Lock': Live interactive graph showing price forecast over next 45 mins ('Wait 6 mins to save $12' or 'Walk 2 blocks to save $7').
   - Ride personalization toggles: Quiet Mode (no music/chat), Temperature (Cool, Warm), Luggage assist, Pet friendly.

3. Smart Curb-Aware Pickup:
   - Visual pickup guidance with walking path to the optimal curb zone, gate, or illuminated landmark to eliminate the '5-minute pickup dance'.
   - Live ETA countdown and driver approach radar.

4. Active Ride HUD & Safety Sentinel:
   - Live turn-by-turn route progress and simulated moving car along the path.
   - Driver card with verified photo, EV model, rating, direct call/chat drawer.
   - 'AI Safety Sentinel': Active anomaly detection monitor (displays route compliance, silent emergency check-in trigger, and discrete one-tap share live trip with trusted contacts).

5. Driver Mode / Dual Toggle:
   - Quick toggle to switch between Rider view and Driver Partner view (showing AI demand heatmaps, earnings calculator with algorithmic transparency, and smart trip offers).

6. Trip Completion & Smart Receipt:
   - Honest breakdown receipt (exact driver payout vs platform fee), driver tipping with custom presets, and AI feedback analyzer (transcribes speech or tags issues without canned menus).

Design specs:
- Sleek, high-contrast dark/light modern UI with dark slate / midnight navy base, electric emerald and vibrant cyan accents, tactile buttons, smooth bottom sheets, and responsive mobile-first shell (works great on mobile and desktop).
- Modular architecture with clean TypeScript interfaces, context/hooks for state, mock API stores, and designated placeholders ready for Lovable Cloud / Supabase backend integration.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/cc179992-e201-4f2e-a012-4534187e8c82).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
