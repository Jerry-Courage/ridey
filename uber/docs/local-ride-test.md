# Local rider and driver trip test

This test uses the Expo Go preview and Neon development schema. Do not use real identity, licence, or registration documents in local testing.

## Accounts and devices

Use three distinct Clerk identities:

1. The existing allowlisted administrator reviews the driver application.
2. A driver account completes onboarding and uploads test documents.
3. A rider account requests the ride.

The admin cannot review their own application or documents. Use two devices for the rider and driver sessions and scan the current Expo Go QR on both. A LAN preview requires both devices on the same Wi-Fi; the tunnel preview works over an internet connection when local network routing is unavailable. Sign into the administrator account on either device when reviewing documents.

## Driver approval

1. Sign up and choose **Driver**.
2. Complete legal identity, licence, and vehicle details.
3. Upload one test file for each required type: identity, licence, and vehicle registration. Use PDF, JPG, or PNG files under 15 MB. Enter a future expiry date for the vehicle registration.
4. Submit the application.
5. Sign into the allowlisted administrator account and open **Driver verification**.
6. Open each uploaded file, approve each current document, then approve the application.
7. Return to the driver account, allow foreground location, and switch **Go online** on.

## Trip lifecycle

1. Sign into the rider account, choose pickup and destination, and request a quote. Local fare uses the pickup country's enabled rate and currency.
2. Request the ride. The driver dashboard refreshes nearby requests every five seconds while online.
3. Accept the request from the driver device. Use **Mark arrived**, **Start trip**, and **Complete ride** in order. Navigation opens Apple Maps on iOS.
4. On the rider device, confirm the completed fare, choose cash or mobile money, and report it paid. On the driver device, confirm receipt.
5. Confirm both accounts show the completed trip in ride history.

The active Ghana development rate is a historical test preset: GHS 1.60 base, GHS 0.66/km, GHS 0.19/minute, and a GHS 4.00 minimum. Uber's latest specific published Accra components are from its 2019 fare reduction; the per-minute component is from its 2016 launch post. Uber later reported fare increases without publishing a replacement component table, and current estimates are trip-specific. These values are not a claim about its live tariff. Configure Ridey's approved local fares before real rides. See the remaining production requirements in the README.
