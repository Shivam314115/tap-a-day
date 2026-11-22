# Privacy Policy for Tap a Day

**Last Updated:** November 22, 2026  
**Effective Date:** November 22, 2026

Welcome to **Tap a Day** ("we", "our", or "the app"). Tap a Day is a calm, private journaling application built around a simple principle: **your memories belong entirely to you**. We believe in kind habit design, zero guilt, and uncompromising privacy.

---

## 1. Principles & Commitments
- **Zero Advertising & No Data Selling:** We do not sell, rent, or monetize your personal data or memories to third parties or data brokers.
- **No Public Profiles or Feeds:** Tap a Day has no public follower counts, likes, public comments, or discoverable feeds.
- **Private by Default:** All journal entries, moods, photos, audio notes, and places you record are strictly private to your account.
- **Always-Free Data Portability:** You can export your entire diary, photos, and voice notes at any time in open formats (JSON / ZIP).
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
| **Camera** (`CAMERA`) | Capture photos directly within the app for a memory. | Optional |
| **Photos / Media** (`READ_MEDIA_IMAGES` / `READ_EXTERNAL_STORAGE`) | Attach existing photos from your device gallery. | Optional |
| **Microphone** (`RECORD_AUDIO`) | Record press-and-talk voice notes for your day. | Optional |
| **Location** (`ACCESS_COARSE_LOCATION` / `ACCESS_FINE_LOCATION`) | Detect city or place name for memories (can also type manually). | Optional |
| **Notifications** (`POST_NOTIFICATIONS`) | Deliver at most one gentle daily reminder at your chosen time. | Optional |
| **Biometrics** (`USE_BIOMETRIC`) | Unlock app locally via fingerprint or face ID (PIN fallback). | Optional |

---

## 4. Security & Encryption
- **Encryption in Transit:** All network communication between the app and cloud services uses TLS 1.3 / HTTPS.
- **Private Cloud Storage:** Media files are stored in private cloud storage buckets accessible solely through short-lived signed URLs generated on-demand.
- **Hardware-Backed Device Security:** Your App Lock PIN is hashed with a cryptographic salt and stored in your device's hardware-backed Secure Keystore (`expo-secure-store`).
- **Offline-First:** Entries are stored locally in an on-device SQLite database and sync in the background when connectivity is available.

---

## 5. Data Retention & Deletion
- **Data Export:** You can export your complete journal history and media at any time from **Settings → Backup & Export → Export Everything**.
- **Account Deletion:** You can delete your account permanently from **Settings → Delete Account**. Upon double confirmation with the phrase `DELETE`:
  1. All database rows across memories, items, preferences, and profile are immediately erased.
  2. All cloud media files are purged.
  3. All local SQLite databases and SecureStore keys are wiped from your device.

---

## 6. Children's Privacy
Tap a Day does not knowingly collect personal information from children under the age of 13.

---

## 7. Contact Us
If you have questions regarding this Privacy Policy or your data, please contact:
- **Email:** support@tapaday.app
- **Website:** https://tapaday.app
