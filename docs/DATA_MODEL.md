# Data Model

Tap a Day operates **local-first** on SQLite (`tapaday.db`, initialized via `src/platform/localDb/migrations.ts`), with a matching Supabase Postgres schema (`supabase/migrations/`) reserved for future Paid Cloud Sync tiers (`CLOUD_SYNC_IMPLEMENTED = false`).

---

## Part A: Active Local SQLite Schema (`tapaday.db`)

Migrations `001`–`008` run automatically during `RootLayout` startup (`app/_layout.tsx`):

### `local_memories`
| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT PRIMARY KEY` | UUID v4 (`crypto.generateUUID()`) |
| `owner_id` | `TEXT NOT NULL` | `'local_user'` offline or authenticated user ID |
| `date` | `TEXT NOT NULL UNIQUE` | `YYYY-MM-DD` |
| `title` | `TEXT` | Optional journal title |
| `mood` | `TEXT` | `happy \| calm \| excited \| grateful \| tired \| sad \| anxious \| loved` |
| `place_name` | `TEXT` | Optional place label |
| `latitude`, `longitude` | `REAL` | Optional coordinates |
| `is_highlight` | `INTEGER` | `0` or `1` |
| `sync_status` | `TEXT` | `'synced' \| 'pending_insert' \| 'pending_update' \| 'pending_delete'` |
| `created_at`, `updated_at` | `TEXT` | ISO-8601 timestamps |

### `local_memory_items`
| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT PRIMARY KEY` | UUID v4 |
| `memory_id` | `TEXT NOT NULL` | Foreign key to `local_memories.id` |
| `item_type` | `TEXT NOT NULL` | `'text' \| 'photo' \| 'video' \| 'voice' \| 'place'` |
| `text_content` | `TEXT` | Journal body text or media caption |
| `media_path` | `TEXT` | `tapaday_media/...` URI (`app_folder`) or persistent gallery URI (`external_gallery`) |
| `latitude`, `longitude`, `place_name` | `REAL` / `TEXT` | Optional place data |
| `duration_sec` | `INTEGER` | Video or voice duration in seconds (added in M005) |
| `size_bytes` | `INTEGER` | File size in bytes (M005) |
| `mime_type` | `TEXT` | e.g. `image/jpeg`, `video/mp4`, `audio/mp4` (M005) |
| `media_source` | `TEXT` | `'app_folder'` or `'external_gallery'` (M005) |
| `external_asset_id` | `TEXT` | `MediaLibrary` asset ID for zero-duplication dedupe (M005) |
| `thumbnail_path` | `TEXT` | Local video poster thumbnail in `tapaday_media/thumbs/` (M005) |
| `sha256` | `TEXT` | Optional content digest (M005) |
| `ocr_text` | `TEXT` | Extracted on-device OCR text for photos/receipts, searched offline (M006) |
| `ocr_status` | `TEXT` | `'none' \| 'pending' \| 'done' \| 'failed'` (M006) |
| `ocr_updated_at` | `TEXT` | ISO-8601 timestamp of last OCR pass (M006) |
| `ai_context` | `TEXT` | Synthesized contextual image summary built from OCR + that day's written notes (M007) |
| `pos_x`, `pos_y` | `REAL` | Freeform canvas X/Y coordinates for draggable Polaroids & floating notes (M007) |
| `item_meta` | `TEXT` | Optional JSON metadata (tilt, floating note marker, zoom layout) (M007) |
| `order_index` | `INTEGER` | Display order |
| `sync_status`, `created_at`, `updated_at` | `TEXT` | Sync/audit columns |

### `local_tasks` & `local_habits` (M007 — Checklist & Habit Tracking)
- `local_tasks`: `id`, `memory_date`, `title`, `is_completed`, `habit_key`, `order_index`, `completed_at`, `created_at`, `updated_at`.
- `local_habits`: `id`, `habit_key` (unique), `label`, `target_per_week`, `created_at`.

### Organization (M008 — Tags, Collections & Pins)
- `local_memories.is_pinned`: local `0`/`1` pin state.
- `local_tags`: deduplicated user-created tag names and normalized lookup keys.
- `local_memory_tags`: many-to-many relationship between memories and tags.
- `local_collections`: user-named local collections.
- `local_collection_memories`: ordered membership rows; deleting a memory removes its memberships but does not delete the collection.

### `local_drafts`, `local_media_uploads`, `local_ai_summaries`, & `sync_queue`
- `local_drafts`: autosaved `write.tsx` text drafts keyed by `date`.
- `local_media_uploads`: local/pending upload ledger (`status`: `'local' | 'pending' | 'uploading' | 'synced' | 'failed'`).
- `local_ai_summaries`: fingerprint-cached weekly/monthly/yearly AI recaps (`period_type`, `period_key`, `source_fingerprint`, `engine`, `model_id`, `summary_text`, M006).
- `sync_queue`: pending metadata mutations reserved for future Paid Cloud Sync activation.

---

## Part B: Reserved Supabase Cloud Schema (Paid Tier Sync)

`docs/diagrams/02-er-diagram.md` & `supabase/migrations/` retain RLS-protected tables (`profiles`, `memories`, `memory_items`, `memory_members`, `notification_prefs`, `subscriptions`, private bucket `media`) ready for when Paid Cloud Sync (`plus` / `family`) is activated.
