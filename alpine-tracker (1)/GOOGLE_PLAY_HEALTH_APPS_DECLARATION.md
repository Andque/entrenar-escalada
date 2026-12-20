# Alpine Tracker - Google Play Health Apps Declaration

**App Name:** Alpine Tracker  
**Package:** `com.alpinetracker.app`  
**Target Category:** Fitness & Sports Tracking (Logbook)  
**Policy Reference:** Google Play Health Apps Policy & Health Connect Policy Requirements  

---

## 1. App Classification & Core Description

Alpine Tracker is a **personal sports logbook** designed for mountain athletes to record and analyze outdoor activities such as sport climbing, mountaineering, hiking, ski touring, and mountain biking.

### Mandatory Non-Medical Disclaimer
> **IMPORTANT SAFETY NOTICE:**  
> Alpine Tracker is strictly a sporting activity log and diary.  
> - It is **NOT** a medical device, clinical diagnostic tool, or medical treatment system.  
> - It does **NOT** provide medical advice, physiological diagnosis, health alerts, or prevention of illness or injury.  
> - It must **NEVER** be relied upon for emergency rescue, search-and-rescue signaling, avalanche detection, or hazardous navigation.  
> Mountain activities carry inherent risks. Users must always carry certified emergency beacon equipment, topographic paper maps, and adhere to official mountain rescue protocols.

---

## 2. Health Connect Policy Compliance

### A. Principle of Proportionality and Need
Alpine Tracker interacts with Android Health Connect solely to allow athletes to import workouts recorded on their smartwatches or sport bands, and optionally sync mountain workouts to their personal fitness hub.

### B. Justification of Requested Health Permissions

| Permission | Purpose & Functional Justification |
| :--- | :--- |
| `android.permission.health.READ_EXERCISE` | Imports exercise sessions (duration, start/end time, activity type: hiking, climbing, skiing, cycling) recorded on user's wearable. |
| `android.permission.health.WRITE_EXERCISE` | Exports mountain activities logged in Alpine Tracker to Health Connect so the user has a unified training history. |
| `android.permission.health.READ_EXERCISE_ROUTES` | Imports GPS tracks associated with an exercise session to visualize the route profile in Alpine Tracker. |
| `android.permission.health.READ_DISTANCE` / `WRITE_DISTANCE` | Reads/writes total kilometers traversed during mountain outings. |
| `android.permission.health.READ_ELEVATION_GAINED` / `WRITE_ELEVATION_GAINED` | Reads/writes vertical ascent in meters (fundamental for alpinism, hiking, and ski mountaineering). |
| `android.permission.health.READ_HEART_RATE` | Reads average and maximum heart rate during high-exertion ascents to display personal effort curves in activity stats. |
| `android.permission.health.READ_SPEED` | Reads descent velocity during skiing or mountain biking. |
| `android.permission.health.READ_STEPS` | Reads approach steps taken during climbing and mountaineering days. |

---

## 3. User Consent & Permission Flow (Runtime Compliance)

1. **Zero Permissions on App Launch:**  
   Alpine Tracker **never** requests Health Connect permissions upon app startup or registration.
2. **Contextual Trigger:**  
   Permissions are only requested when the user navigates to **Settings ➔ Health Connect** or **Privacy Center** and clicks **"Conectar Health Connect"** or **"Sincronizar"**.
3. **Android Rationale Screen:**  
   The manifest declares `<action android:name="androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE" />` linking to the rationale and privacy center.
4. **Revocation & Deletion:**  
   Users can revoke Health Connect synchronization at any time:
   - Within Alpine Tracker: 1-click revocation clears all synced Health Connect IDs and prevents any future background or foreground reads.
   - Within Android System Settings: User can revoke individual data types anytime in **Settings ➔ Security & Privacy ➔ Health Connect**.

---

## 4. Prohibited Uses Confirmation

* **No Data Selling:** Alpine Tracker does NOT sell, rent, or trade Health Connect data to any third party.
* **No Advertising Use:** Health Connect data is NEVER used for targeted advertising, retargeting, creditworthiness evaluation, or insurance underwriting.
* **No Secondary Processing:** Health Connect data is strictly isolated to the user's private logbook.
