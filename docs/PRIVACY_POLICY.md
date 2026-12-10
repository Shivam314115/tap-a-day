# Privacy Policy for Tap a Day

**Last Updated:** December 8, 2026

**Effective Date:** November 22, 2026

Welcome to **Tap a Day** ("we", "our", or "the app"). Tap a Day is a calm, private journaling application built around a simple principle: **your memories belong entirely to you**. We believe in kind habit design, zero guilt, and uncompromising privacy.

---

## 1. Principles & Commitments
- **Zero Advertising & No Data Selling:** We do not sell, rent, or monetize your personal data or memories to third parties or data brokers.
- **No Public Profiles or Feeds:** Tap a Day has no public follower counts, likes, public comments, or discoverable feeds.
- **Private by Default:** Core journaling can be used locally without an account. The current codebase also retains optional account/auth and remote-capable modules; strict no-network compliance is a product target under audit, not a verified property of this build.
- **Local JSON portability:** The current JSON archive exports journal data and media references, but does not embed photo, video, or voice file bytes. Full-media archive portability is planned, not currently available.
- **Permanent Account Deletion:** You have the absolute right to delete your account and all associated data permanently at any time.

---

## 2. Information We Collect and How We Use It

### A. Account Information
Optional sign-up/sign-in code remains in the current repository. When you choose to use it, account information may be processed by the configured Supabase auth service. The product brief targets hiding/removing account flows; that change is not implemented yet. When you sign up, the current flow may collect:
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
- **Local-first core storage:** Memories, drafts, OCR text, generated statistics/summaries, and captured media (`tapaday_media/`) are stored on-device in SQLite and the app media folder. `CLOUD_SYNC_IMPLEMENTED = false` disables the main sync path. However, optional Supabase modules, remote model-download URLs, geocoding, and external map handoffs remain in the codebase; this build is not yet certified as having zero network calls.
- **No Gallery Duplication:** Photos and videos attached from your device gallery are referenced in-place without making extra copies, and deleting an entry from Tap a Day never deletes your original device gallery files.
- **Hardware-Backed Device Security:** Your App Lock PIN is hashed with a cryptographic salt and stored in your device's hardware-backed Secure Keystore (`expo-secure-store`).
- **Network-capable paths:** If optional auth or remote-capable services are used, they may contact their providers. The exact network behavior must be reviewed before release against the local-only product target.

---

## 5. Data Retention & Deletion
- **Data Export:** You can export journal data and media references as a JSON archive from **Settings → Backup & Export**. The archive does not contain photo, video, or voice file bytes.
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

> **Policy maintenance note:** This document is a code-informed product policy, not a substitute for release/legal review. Revalidate every statement after the local-only audit and before publishing. See `docs/AUDIT.md` and `docs/NATIVE_REQUIREMENTS.md`.
