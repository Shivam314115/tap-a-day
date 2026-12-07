# Privacy Policy for Tap a Day

**Last Updated:** November 22, 2026  
**Effective Date:** November 22, 2026

Welcome to **Tap a Day** ("we", "our", or "the app"). Tap a Day is a calm, private journaling application built around a simple principle: **your memories belong entirely to you**. We believe in kind habit design, zero guilt, and uncompromising privacy.

---

## 1. Principles & Commitments
- **Zero Advertising & No Data Selling:** We do not sell, rent, or monetize your personal data or memories to third parties or data brokers.
- **No Public Profiles or Feeds:** Tap a Day has no public follower counts, likes, public comments, or discoverable feeds.
- **Private by Default:** All journal entries, moods, photos, audio notes, and places you record are strictly private to your account.
- **Always-Free Data Portability:** You can export your entire local diary and metadata at any time in JSON format (`export-user-data` / local JSON export).
- **Permanent Account Deletion:** You have the absolute right to delete your account and all associated data permanently at any time.

---

## 2. Information We Collect and How We Use It

### A. Account Information
When you sign up, we collect:
- **Email address** or authentication identifier (e.g., Google Sign-In) to manage your private account session.
- **Display name** (optional) and journal reflection interests chosen during onboarding to deliver daily personalized writing prompts.

### B. Journal Content & Memories
- **Written text & notes:** Your journal thoughts, titles, and reflections.
- **Mood selections:** Emotional check-in glyphs and labels (e.g., Happy, Calm, Grateful, Tired) used to calculate your streak and display your monthly/yearly calendar heat-map.
- **Photos & Media:** Images you select or capture to preserve moments.
- **Voice recordings:** Short audio notes (up to 3 minutes on the Free plan).
- **Location & Place tags:** Approximate or city-level place tags you choose to attach to memories.

---

## 3. Device Permissions & Transparency
Tap a Day requests only device permissions essential for core diary features:

| Permission | Purpose | Optional / Mandatory |
|---|---|---|
| **Camera** (`CAMERA`) | Capture photos and videos directly within the app's private folder. | Optional |
| **Photos / Videos / Media** (`READ_MEDIA_IMAGES` / `READ_MEDIA_VIDEO` / `READ_EXTERNAL_STORAGE`) | Link existing photos and videos from your device gallery without duplicating them. | Optional |
| **Microphone** (`RECORD_AUDIO`) | Record voice notes and video audio into your private journal folder. | Optional |
| **Location** (`ACCESS_COARSE_LOCATION` / `ACCESS_FINE_LOCATION`) | Detect city or place name for memories (can also type manually). | Optional |
| **Notifications** (`POST_NOTIFICATIONS`) | Deliver at most one gentle daily reminder at your chosen time. | Optional |
| **Biometrics** (`USE_BIOMETRIC`) | Unlock app locally via fingerprint or face ID (PIN fallback). | Optional |

---

## 4. Security & Storage
- **Local-First by Default:** Memories, drafts, and captured media (`tapaday_media/`) are stored privately on your own device in an on-device SQLite database (`tapaday.db`). Optional cloud backup will only apply if you later opt into a paid cloud sync plan.
- **No Gallery Duplication:** Photos and videos attached from your device gallery are referenced in-place without making extra copies, and deleting an entry from Tap a Day never deletes your original device gallery files.
- **Hardware-Backed Device Security:** Your App Lock PIN is hashed with a cryptographic salt and stored in your device's hardware-backed Secure Keystore (`expo-secure-store`).
- **Encryption in Transit:** Optional authentication and future cloud sync traffic uses TLS 1.3 / HTTPS.

---

## 5. Data Retention & Deletion
- **Data Export:** You can export a JSON archive of your complete journal history at any time from **Settings → Backup & Export → Export Journal Backup (JSON)**.
- **Permanent Data & Account Deletion:** You can erase all Tap a Day data from **Settings → Delete Account & All Data** (confirming with `DELETE`):
  1. All local SQLite tables (`local_memories`, `local_memory_items`, `local_drafts`, `local_media_uploads`, `sync_queue`) and the app's `tapaday_media/` folder are wiped immediately (your external device gallery photos/videos remain untouched).
  2. Local SecureStore App Lock keys are deleted.
  3. If you signed into an optional cloud account, remote profile/cloud rows are also erased.

---

## 6. Children's Privacy
Tap a Day does not knowingly collect personal information from children under the age of 13.

---

## 7. Contact Us
If you have questions regarding this Privacy Policy or your data, please contact:
- **Email:** support@tapaday.app
- **Website:** https://tapaday.app
