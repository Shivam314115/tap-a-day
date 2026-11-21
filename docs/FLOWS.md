# Flows (written form)

Diagrams are in `docs/diagrams/`. This file is the step-by-step version.

## 1. Onboarding (V1)
1. Welcome -> Sign up (email, phone OTP or Google).
2. Your interests: multi-select; saved to `profiles.interests`; used to pick daily prompts.
3. App lock: set a PIN (confirm), optionally enable biometrics. Cannot be skipped.
4. Choose a reminder time (default evening). Notification permission requested here, with a calm explanation.
5. Land on Home.

## 2. Capture a day (V1, target under 30 seconds)
1. Tap + on Home (or tap a date on Calendar) -> Add sheet.
2. Choose Write, Photo or Voice.
3. Write: pick a mood, type text, optional title, optional Highlight. Autosave to local draft every few seconds.
4. Photo: camera or gallery, compress locally, optional caption.
5. Voice: press and hold to record, live waveform; limit comes from `plans.ts`.
6. Save: write to SQLite (pending). If online, upload media and upsert memory and item rows; if offline, keep queued and sync later.
7. Day page updates; the calendar cell is colored by mood; streak updates.
8. Over a limit: block only the new item and show one gentle upgrade line. Existing data is never touched.

## 3. Streak (gentle)
- Count consecutive days with at least one item. Show `current` and `longest`.
- On a gap show "Welcome back" in neutral styling. Never show zero in red, never use guilt copy.

## 4. Relive (V1)
- Calendar (month): marked days colored by mood; tap -> Day page.
- Year view: heat-map; level by item count that day (0, 1, 2-3, 4-6, 7+); tap -> Day page.
- Memory story: read-only presentation of a day (photo, date, place, text, voice, mood).
- Search: keyword, date or year, place, mood. Results open the Day page.

## 5. Backup and export (V1)
- Backup status shows last sync time and storage used vs plan limit; "Sync now" triggers the sync worker.
- Export everything: call `export-user-data`; show progress; deliver ZIP (and PDF for chosen range) through a short-lived signed URL via the OS share sheet. Always free.
- Delete account: confirm twice; Edge Function removes rows and media.

## 6. Daily reminder (V1)
- One local notification at the chosen time, with a prompt from `src/config/prompts.ts`. User can change time or turn it off. Never more than one per day.

## 7. Share a day (V2)
1. Owner tags a person on a day or invites by link/QR and picks Can add or Can view.
2. Invitee sees only the invitation. Accept -> access per role. Decline -> silent.
3. Contributors add their own photos, notes and voice; each is labeled with name and color.
4. Anyone can leave and take their own additions (see `docs/PERMISSIONS.md`).

## 8. Circles (V2)
Create a small private group; members accept; a weekly prompt appears for everyone; each member adds a response; members read each other's responses.

## 9. Trips and recap (V2)
Group days into a trip with a cover photo and a day-by-day timeline. Weekly recap summarizes memory count, trips, voice notes, a mood bar chart and starred highlights. "On this day" surfaces past-year memories gently.

## 10. Keepsakes (V3)
- Book: pick trip or year, cover, layout (Classic, Modern, Scrapbook); voice notes become scannable QR codes; preview as PDF; order printed hardcover or softcover with delivery address and phone.
- Time capsule: write a letter with photos or voice, seal until a date; at unlock send a notification and offer a reply.
- Year in review: each December, show memories saved, trips, voice notes and top mood, with one tap to generate a book.

## 11. Plan lapse (all versions after payments)
Plan reverts to Free limits. Nothing deleted or hidden. New additions beyond Free limits are blocked with a gentle note. Export always available.
