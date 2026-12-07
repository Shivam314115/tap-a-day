# Data Model

Tap a Day operates **local-first** on SQLite (`tapaday.db`, initialized via `src/platform/localDb/migrations.ts`), with a matching Supabase Postgres schema (`supabase/migrations/`) reserved for future Paid Cloud Sync tiers (`CLOUD_SYNC_IMPLEMENTED = false`).

---

## Part A: Active Local SQLite Schema (`tapaday.db`)

Migrations `001`–`005` run automatically during `RootLayout` startup (`app/_layout.tsx`):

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
| `order_index` | `INTEGER` | Display order |
| `sync_status`, `created_at`, `updated_at` | `TEXT` | Sync/audit columns |

### `local_drafts`, `local_media_uploads`, & `sync_queue`
- `local_drafts`: autosaved `write.tsx` text drafts keyed by `date`.
- `local_media_uploads`: local/pending upload ledger (`status`: `'local' | 'pending' | 'uploading' | 'synced' | 'failed'`).
- `sync_queue`: pending metadata mutations reserved for future Paid Cloud Sync activation.

---

## Part B: Reserved Supabase Cloud Schema (Paid Tier Sync)

`docs/diagrams/02-er-diagram.md` & `supabase/migrations/` retain RLS-protected tables (`profiles`, `memories`, `memory_items`, `memory_members`, `notification_prefs`, `subscriptions`, private bucket `media`) ready for when Paid Cloud Sync (`plus` / `family`) is activated.
