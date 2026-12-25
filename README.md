# TrikeGo — Tricycle Ride-Hailing Mobile App (Expo + Firebase)

A full-stack local tricycle / auto-rickshaw ride-hailing mobile application built with **Expo (React Native, TypeScript, Expo Router)** and **Firebase (Firebase Auth, Cloud Firestore, Real-time `onSnapshot` listeners, Atomic Transactions, and Security Rules)**.

---

## Features

- **Authentication & Roles**: Email & Password sign-in/sign-up via Firebase Auth with persistent sessions (`AsyncStorage` on native, browser storage on web), and role-based routing for `rider`, `driver`, and `admin` (operator).
- **Rider Experience**:
  - Live interactive map showing nearby online, verified tricycles (`onSnapshot` on `driver_profiles` + Haversine filtering).
  - Pickup & drop-off selection via address search/autocomplete (OpenStreetMap Nominatim) or interactive map pin-drop.
  - Route & fare calculation (base fare, per-km, per-min, minimum fare, extra passenger fee, night & surge multipliers).
  - Real-time trip tracking (`requested` → `accepted` → `arriving` → `in_progress` → `completed` / `cancelled`), driver & tricycle plate/body/permit card, Call & In-Trip Chat (`rides/{rideId}/messages`), and post-trip rating.
- **Driver (Tricycle Operator) Experience**:
  - Online/Offline toggle with battery-conscious GPS broadcasting (`expo-location`, 5s / 15m throttle).
  - Incoming nearby ride request alerts with a 30-second countdown and atomic Firestore `runTransaction` acceptance (`acceptRide`) to prevent double-booking.
  - External turn-by-turn navigation link, in-trip chat, status progression controls, and daily/total earnings dashboard.
- **Operator / Admin Console**:
  - Verify/unverify registered tricycle drivers and configure the active `fare_rules` tariff.

---

## Project Structure

```text
app/                    # Expo Router routes ((auth), (rider), (driver), (admin))
src/
  lib/                  # Firebase client, config, geo/fare math, chunked storage, theme
  types/                # Strongly typed Firestore & ride domain types
  services/             # Auth, Ride (transactions), Driver, Geocoding, Chat, Admin services
  hooks/                # Auth, Location, DriverTracking, NearbyDrivers, ActiveRide, IncomingRequests, Chat
  components/           # MapCanvas (+ web fallback), SearchModal, FareCard, Stepper, Chat, Rating
firebase/
  firestore.rules       # Security Rules for profiles, driver_profiles, fare_rules, rides, messages, ratings
  firestore.indexes.json# Recommended composite indexes
__tests__/              # Unit tests for geo/fare math, ride state machine, and chunked storage
```

---

## Firebase Setup Guide

### 1. Create a Firebase Project
1. Go to https://console.firebase.google.com and click **Create a project**.
2. Register a **Web app** (`</>` icon) inside Project Settings and copy the `firebaseConfig` values.

### 2. Enable Auth & Cloud Firestore
1. **Authentication** → **Get started** → **Sign-in method** → enable **Email/Password**.
2. **Firestore Database** → **Create database** → choose a region and start in **Production mode** (or Test mode while experimenting).
3. In **Firestore Database** → **Rules**, paste the contents of `firebase/firestore.rules` and click **Publish**.

### 3. Configure `.env`
```powershell
Copy-Item .env.example .env
```
Fill in all six `EXPO_PUBLIC_FIREBASE_*` keys in `.env` using your Firebase Web App config.

*(Optional — Recommended for production road distance & routing)* Add your Google Maps API key to `.env`:
```env
EXPO_PUBLIC_GOOGLE_MAPS_API_KEY=your-google-maps-api-key
```
Enable these APIs in **Google Cloud Console → APIs & Services → Library**:
- **Directions API** (route distance, live-traffic ETA, and map polyline)
- **Distance Matrix API** (accurate road distance & ETA calculations)
- **Places API** & **Geocoding API** (address search & reverse geocoding)
- **Maps SDK for Android** / **Maps SDK for iOS** (native Google Maps view)

*(If left blank, the app automatically falls back to OpenStreetMap Nominatim + OSRM + Haversine.)*

### 4. Install & Run Expo
```powershell
npm install
npx expo install --fix
npx expo start
```

### 5. Verify a Driver or Promote an Admin (Firebase Console)
1. Sign up a **Rider** and a **Driver** in the app.
2. Open **Firestore Database** → **Data**:
   - To verify a driver: open `driver_profiles/{driverUid}` and set `is_verified` to `true`.
   - To make an admin/operator: open `profiles/{userUid}` and change `role` from `rider` to `admin`.

---

## Testing

```powershell
# Unit tests (Node 24 native test runner)
node --test __tests__/core.test.ts

# TypeScript check (after npm install)
npx tsc --noEmit
```
