# DHRUV — Polar Operations

An installable, offline-capable prototype for SIH26062. The Voyage Spine connects expedition planning, cargo, station stock and personnel response. All sample data is generated on first launch and stored locally in IndexedDB (with a localStorage fallback).

## Deployed Link

https://dhruv-saveetha.vercel.app/

## Run locally

Service workers require localhost or HTTPS. With Node.js 22 or newer installed, run:

```powershell
npm start
```

Open <http://localhost:4173>. On first launch, the demo seeds 60 cargo records, three station inventories, 35 personnel, route legs and active incident examples. Changes are saved locally before entering the demo sync queue.

## Demo script

1. Select **3-MIN DEMO** in Base Camp, or move between the route stops.
2. In Voyage Board, add a leg and submit it for approval. Cycle the role button to approve it as Expedition Leader.
3. In Crate Ledger, create a crate. Open it to inspect its label and record a custody checkpoint. Scan uses `BarcodeDetector` where supported; the manual ID fallback works on all devices.
4. In Larder, log consumption and see days remaining/reorder status update.
5. In Muster, sign out a field party and hold SOS for three seconds to create an incident with the escalation route.
6. Tap **SYNC TIDE** to simulate disconnect/reconnect and clear the local demo queue. Data remains on this device.

The guided demo opens each station and presents the action to take. It does not silently fabricate scans, approvals, stock actions or emergency acknowledgements.

## Install and offline

Serve the folder over localhost/HTTPS, then use the browser's install action. The service worker caches the app shell. IndexedDB stores demo changes first; the connection button simulates a local queue sync. Polar Night and Whiteout preferences are device-local. Google Fonts load when online and fall back to system fonts offline.

## Hosting

Run the Node server with npm start. For hosting, use a Node host and HTTPS. Keep the project root private and serve browser assets through the server's public routes.

## Environment variables

Use the existing .env file or copy .env.example to .env and set DATABASE_URL. When DATABASE_URL is absent, the server uses host, port, database, user and supabase_db_password when all are present, or supabase_uri otherwise. These settings are server-side only.

GET /api/health reports whether the database is reachable. App operations still use local demo data.


## Included in this prototype

- Polar Day/Night themes, Whiteout mode, responsive route navigation and accessible-labelled controls.
- Base Camp route/analytics, Voyage Board leg creation and approval states, Crate Ledger search/filter/create/custody/print/scan fallback, Larder thresholds and stock updates, Muster roster/check-in/field-party/SOS.
- Local-first IndexedDB persistence, offline simulation, pending queue and reconnect demo; installable PWA app-shell cache.
- CSV manifest export and synthetic seed records.

## Not implemented / production gaps

- Supabase authentication, Realtime, server sync, role enforcement, remote delta sync, compression/backoff and manual conflict-resolution UI. The demo role selector is a view switch, not access control.
- Live GPS/SOS delivery, acknowledgement/resolution workflow, medical roster/privacy controls, real device/RFID integration, and independently validated QR encoding. The printed crate matrix is a visual prototype, not a scannable QR code.
- PDF report export, full expedition-specific data separation, Arctic dataset switch beyond the mission label, actual drag-to-reorder legs, and automated Lighthouse audit. The demo uses generated, fictional records.
- This workspace is not connected to Vercel, so no public deployment URL has been created.
