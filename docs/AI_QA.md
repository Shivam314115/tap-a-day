# AI and OCR QA Report & Manual Checklist

Use this checklist on a named Android device and a local seeded dataset. Record build hash, OS, RAM, selected model, network state, exact inputs, outputs, latency, and pass/fail.

## Automated Fixture Q&A Suite (`src/features/insights/__tests__/qaFixture30.test.ts`)

- **Fixture size:** 30 entries across 2025–2026 (notes, titles, places, moods, and scanned OCR receipts/tickets)
- **Measured Hit@5:** **30 / 30 (100%)** (`misses=[]`) `[VERIFIED]`
- **Grounding check:** All 30 responses include `"Draft: check against your entries."`; Question #30 (`"Did I go scuba diving with dolphins in Antarctica?"`) returns 0 sources and states plainly that no matching entries were found.

| ID | Question | Expected source | Category | Hit@5 |
|---|---|---|---|---|
| 01 | When did I drink roasted hojicha tea? | `f01` (`2026-03-04`) | Direct keyword | Pass |
| 02 | What did I bake in March? | `f02` (`2026-03-14`) | Month + keyword | Pass |
| 03 | Where was my dentist cleaning receipt from? | `f03` (`2026-03-22`) | OCR + note | Pass |
| 04 | When did I replace my bicycle brake pads? | `f04` (`2026-04-09`) | Keyword | Pass |
| 05 | What did I make at the Clay Studio? | `f05` (`2026-04-18`) | Place + note | Pass |
| 06 | Where did we go for Mom birthday dinner? | `f06` (`2026-05-03`) | Title + note | Pass |
| 07 | What seat number was on my Seattle boarding pass? | `f07` (`2026-05-19`) | OCR-only fact | Pass |
| 08 | When did I ride the Bainbridge Ferry? | `f08` (`2026-06-07`) | Place + note | Pass |
| 09 | What happened at Ocean Beach on solstice? | `f09` (`2026-06-21`) | Place + title | Pass |
| 10 | How much was the brass fountain pen receipt? | `f10` (`2026-07-11`) | OCR + note | Pass |
| 11 | Where did Milo chase tennis balls? | `f11` (`2026-07-29`) | Entity keyword | Pass |
| 12 | When did I watch the Perseid meteor shower? | `f12` (`2026-08-15`) | Keyword | Pass |
| 13 | Where did I buy cedar wood stain and brass hinges? | `f13` (`2026-08-26`) | Keyword | Pass |
| 14 | What concerto did Nora play at Conservatory Hall? | `f14` (`2026-09-08`) | Entity + place | Pass |
| 15 | Which ramen shop did I visit during thunder? | `f15` (`2026-09-19`) | OCR + note | Pass |
| 16 | Where did I get heirloom pumpkins and apple cider? | `f16` (`2026-10-02`) | Keyword | Pass |
| 17 | When did I submit quarterly tax paperwork? | `f17` (`2026-10-15`) | Keyword | Pass |
| 18 | How far did I run at Crissy Field? | `f18` (`2026-10-28`) | Place + paraphrase | Pass |
| 19 | What vitamin dosage was on my pharmacy receipt? | `f19` (`2026-11-05`) | OCR-only fact | Pass |
| 20 | Where did the jazz trio play an upright bass solo? | `f20` (`2026-11-14`) | Keyword | Pass |
| 21 | What pie did I bake for Thanksgiving? | `f21` (`2026-11-26`) | Keyword | Pass |
| 22 | When was my car tire rotation invoice? | `f22` (`2026-11-30`) | OCR + note | Pass |
| 23 | What essay did I outline at Main Library? | `f23` (`2026-12-02`) | Place + note | Pass |
| 24 | What happened this week at Sightglass Coffee? | `f24` (`2026-12-04`) | Relative week filter + OCR | Pass |
| 25 | Where did I get my wool coat sleeves hemmed? | `f25` (`2026-12-06`) | Keyword | Pass |
| 26 | Which jazz records did I play while wrapping gifts? | `f26` (`2026-12-07`) | Keyword | Pass |
| 27 | What craft did I glue inside glass jars today? | `f27` (`2026-12-08`) | Relative today filter | Pass |
| 28 | What happened last March in botanical garden? | `f01` (`2026-03-04`) | Relative `"last March"` filter | Pass |
| 29 | When did we watch fireworks at Zephyr Cove? | `f29` (`2025-07-04`) | Cross-year place | Pass |
| 30 | Did I go scuba diving with dolphins in Antarctica? | None (`null`) | Unsupported / no evidence | Pass |

## Manual Device QA Checklist

- [ ] Editor summary returns scored sentences under 3s on target Android phone (`[UNVERIFIED]` on physical GGUF hardware; verified in Jest & emulator deterministic run).
- [ ] Title/tag suggestion is editable; applying it updates draft fields without auto-saving until user taps Save.
- [ ] Task/date extraction resolves `"tomorrow"`, `"next Friday"`, `"next week"` relative to the entry's `YYYY-MM-DD` date.
- [ ] Navigating away or tapping Cancel while AI is generating aborts cleanly without mutating the editor.
- [ ] Q&A shows tappable source-date chips -> `/day/[date]`, or states no matching entries were found, and labels every answer `"Draft: check against your entries."`.
- [ ] Model Manager lives under **Settings > Advanced** (`app/settings-advanced.tsx`); Smart features toggle disables AI cleanly across Write and Insights.
- [ ] Interrupted or non-GGUF corrupt model downloads are rejected by `verifyModelFileIntegrity` and cleaned up from `.part` staging.
- [ ] Native `llama.rn` GGUF download + inference on physical Android device (`>= 4 GB` RAM) (`[UNVERIFIED]`: emulator has no pre-loaded GGUF weights).
- [ ] Native ML Kit OCR scan on real camera/gallery JPEG on physical Android (`[UNVERIFIED]`).
