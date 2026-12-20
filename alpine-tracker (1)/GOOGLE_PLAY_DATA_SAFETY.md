# Alpine Tracker - Google Play Console Data Safety Declaration

**Application Name:** Alpine Tracker  
**Package Name:** `com.alpinetracker.app`  
**Developer Contact:** `privacy@alpinetracker.app`  
**Privacy Policy URL:** `https://alpinetracker.app/privacy-policy`  
**Account & Data Deletion URL:** `https://alpinetracker.app/delete-account`  
**Category:** Sports & Outdoors / Logbook

---

## 1. Overview of Data Practices

| Question | Play Console Answer | Technical Justification |
| :--- | :--- | :--- |
| **Does your app collect or share any of the required user data types?** | **Yes** | The app collects user-authorized sports telemetry, GPS tracks, photos, and health metrics. |
| **Is all user data collected by your app encrypted in transit?** | **Yes** | All network communications strictly require HTTPS / TLS 1.3 via `usesCleartextTraffic="false"` and Android Network Security Config. |
| **Do you provide a way for users to request that their data be deleted?** | **Yes** | Users can delete all their data in 1 click in the in-app Privacy Center (`/privacy`) or via the public web URL (`/delete-account`). |
| **Does the app adhere to the Google Play Families Policy?** | **No (Not directed to children)** | The app is intended for adult athletes (18+) practicing alpine sports. |

---

## 2. Detailed Data Classification & Usage Matrix

### A. Location Data

#### 1. Approximate Location (Coarse Location)
* **Collected?** Yes
* **Shared with third parties?** No (unless user connects Strava/Garmin)
* **Ephemeral or Stored?** Stored in user's private Firestore account
* **Is this data optional?** Yes (user can decline or withdraw consent)
* **Purposes:**
  * App functionality (Display mountain regions, weather alerts, coarse starting areas)
  * Account management
* **Security Controls:**
  * Masked by default in public views (500m - 5000m privacy radius around activity start/end).

#### 2. Precise Location (Fine GPS Coordinates)
* **Collected?** Yes
* **Shared with third parties?** No (unless user explicitly links Strava or Garmin)
* **Ephemeral or Stored?** Stored as GPX track in private `tracks` collection
* **Is this data optional?** Yes (user can manually log activities without GPS tracks)
* **Purposes:**
  * App functionality (Recording ascent routes, distance, elevation profiles, slope angles, and display on topographic maps)
* **Security Controls:**
  * Restricted Firestore rules: Only document owner can read raw GPS points.
  * Start and finish masking hides sensitive locations (home, car, trailhead).
  * No background location requested (`ACCESS_BACKGROUND_LOCATION` is omitted).

---

### B. Health and Fitness Data

#### 1. Fitness and Exercise Info
* **Collected?** Yes (Duration, distance, elevation gain, climbing style, pitches, speed)
* **Shared?** No (Transferred to Strava/Garmin only upon explicit user export)
* **Stored?** Yes, encrypted in Firestore.
* **Purposes:** App functionality (Sports logbook, progression stats).

#### 2. Health Connect Records (Android Health Connect API)
* **Data Types:** Heart rate, steps, elevation gained, exercise sessions, exercise routes.
* **Collected?** Yes, **ONLY** if user explicitly connects Health Connect in Settings.
* **Shared?** No. Never sold, never transferred to data brokers or advertising networks.
* **Consent:** Requested dynamically at runtime only when tapping "Sincronizar Health Connect".
* **Revocation:** In-app one-tap revocation resets permissions and deletes cached tokens.
* **Disclaimer:** **Alpine Tracker is a personal sports logbook. It is NOT a medical device, does not provide medical advice, diagnosis, or treatment, and must not be used for emergency rescue.**

---

### C. Personal Info

#### 1. Email Address
* **Collected?** Yes (via Firebase Authentication or Google Sign-In)
* **Shared?** No.
* **Purposes:** Account management, authentication, and data portability exports.

#### 2. User Identifiers (Firebase UID)
* **Collected?** Yes (Opaque Firebase UID)
* **Shared?** No.
* **Purposes:** Authorization and data isolation across database collections.

---

### D. Photos and Media

#### 1. Photos
* **Collected?** Yes (Photos of routes, crags, summits, or equipment uploaded by user)
* **Shared?** No.
* **Storage:** Cloudinary / Firebase Storage with authenticated upload signatures.
* **Purposes:** App functionality (Visual memory of the climb/tour).
* **Control:** User can delete individual photos or purge all photos at once in the Privacy Center.

---

### E. App Diagnostics and Identifiers

#### 1. Crash logs and performance diagnostics
* **Collected?** Firebase Performance / Analytics (Anonymous, non-PII).
* **Shared?** No.
* **Purposes:** App stability, crash diagnosis.

---

## 3. Account Deletion Fulfillment (Google Play Policy)

Google Play requires that apps allowing account creation provide a complete deletion path:
1. **In-App Deletion:**
   * Path: Settings ➔ Privacy & Data Control Center (`/privacy`) ➔ Danger Zone ➔ "Eliminar Cuenta Permanentemente".
   * Requires double confirmation (typing "BORRAR" or "DELETE").
   * Calls `/api/privacy/delete-account`, purging:
     * All Firestore collections (`activities`, `tracks`, `user_stats`, `gear`, `packs`, `guides`, `settings`).
     * All uploaded photos.
     * All OAuth tokens and secrets (Strava, Garmin, Health Connect).
     * Firebase Auth record.
     * All client local caches, IndexedDB, and SQLite tables.
2. **Public Web Deletion URL:**
   * URL: `https://alpinetracker.app/delete-account`
   * Open to any user worldwide via any web browser without needing the Android app installed.
   * Allows authenticated one-click deletion or submitting an email-verified deletion request processed within 48 hours.
