# Future User Data API Specification (`User API`)

Defines the structured, user-owned local export & upcoming API payload (`src/features/userApi/userApiFormatter.ts`) so users can connect their Tap a Day tasks, habit streaks, moods, summaries, and OCR photo context to external apps, automations, or personal dashboards once the opt-in User API endpoint launches.

---

## 1. Local Builder Ready Now (`buildUserApiSnapshot`)

Even while Tap a Day runs **100% local-first**, `buildUserApiSnapshot()` assembles the exact canonical JSON schema from SQLite (`tapaday.db`):

```json
{
  "schemaVersion": "1.0",
  "generatedAt": "2026-12-07T18:15:00.000Z",
  "userId": "local_user",
  "summaryStats": {
    "totalMemories": 14,
    "totalWords": 1820,
    "currentStreak": 5,
    "longestStreak": 12,
    "dominantMood": "calm"
  },
  "habits": [
    {
      "habitKey": "read",
      "label": "Read",
      "completedCount": 9,
      "totalTasks": 11,
      "completionRate": 82,
      "currentStreak": 4
    }
  ],
  "tasks": [
    {
      "id": "uuid",
      "date": "2026-12-07",
      "title": "Read 20 pages",
      "completed": true,
      "habitKey": "read",
      "completedAt": "2026-12-07T17:45:00.000Z"
    }
  ],
  "memories": [
    {
      "id": "uuid",
      "date": "2026-12-07",
      "title": "Morning espresso",
      "mood": "happy",
      "placeName": "Jaipur",
      "notesCount": 1,
      "photos": [
        {
          "id": "uuid",
          "caption": "Bakery bill",
          "ocrText": "Total 420 INR Cardamom Bun",
          "aiContext": "Captured at Jaipur during 'Morning espresso' (happy); receipt shows 420 INR Cardamom Bun."
        }
      ]
    }
  ]
}
```

---

## 2. Planned Future Endpoints (Cloud / Token-Gated Phase)

When opted into the future Paid Cloud + User API tier:
- `GET /v1/me/overview` — summary stats, streaks, latest AI recap.
- `GET /v1/me/tasks?date=YYYY-MM-DD` — notebook tasks & completion toggles.
- `GET /v1/me/habits` — per-habit completion rates & active streaks.
- `GET /v1/me/memories?from=&to=` — notes, moods, OCR text, and synthesized photo `aiContext`.
- Auth model: scoped read/write personal bearer tokens (`tapaday_pat_...`), revocable per integration, zero third-party data resale.
