# Google Play Store: Data Safety Section Responses

This document provides exact responses for completing the **Data safety** questionnaire in the Google Play Console for **Tap a Day** (`com.tapaday.app`).

---

## 1. Overview
- **Does your app collect or share any of the required user data types?**  
  **Yes** (The app collects user-provided journal text, photos, audio, and location to deliver the diary service).
- **Is all of the user data collected by your app encrypted in transit?**  
  **Yes** (All network traffic is encrypted via HTTPS / TLS 1.3).
- **Do you provide a way for users to request that their data is deleted?**  
  **Yes** (Users can request account deletion in-app via Settings or via support email, which triggers complete database and media purging).

---

## 2. Data Sharing
- **Does your app share user data with any third party?**  
  **No.** Tap a Day does not share, rent, or sell any user data to third parties, advertising networks, or data brokers.

---

## 3. Data Collection by Category

### A. Location
- **Data type:** Approximate location & Precise location
- **Collected:** Yes (when permission granted by user)
- **Shared:** No
- **Ephemeral:** Yes (coordinates are converted to place names and stored with memory)
- **Required / Optional:** Optional (user can deny permission and type place name manually)
- **Purposes:** App functionality (tagging memories with places)

### B. Personal Info
- **Data type:** Name & Email address
- **Collected:** Yes
- **Shared:** No
- **Ephemeral:** No
- **Required / Optional:** Required for account authentication and cloud backup
- **Purposes:** Account management, App functionality

### C. Photos and Videos
- **Data type:** Photos
- **Collected:** Yes (user selected images)
- **Shared:** No
- **Ephemeral:** No
- **Required / Optional:** Optional (user can use text-only journaling)
- **Purposes:** App functionality (attaching photos to diary entries)

### D. Audio Files
- **Data type:** Voice or sound recordings
- **Collected:** Yes (voice notes)
- **Shared:** No
- **Ephemeral:** No
- **Required / Optional:** Optional
- **Purposes:** App functionality (voice journaling)

### E. App Activity & Interactions
- **Data type:** Other user-generated content (diary text, mood selections)
- **Collected:** Yes
- **Shared:** No
- **Ephemeral:** No
- **Required / Optional:** Required for core journaling experience
- **Purposes:** App functionality

---

## 4. Security Practices
- **Data encrypted in transit:** Yes, via modern cryptographic protocols (TLS).
- **Data deletion mechanism:** Users can delete their data in two ways:
  1. In-app: **Settings → Delete Account & All Data** (requires entering "DELETE").
  2. Web/Email: Requesting deletion via support@tapaday.app.
- **Independent Security Review:** Passed internal automated security audit suite verifying RLS policies, zero secret leaks, and SecureStore PIN hashing.
