# Data model

ER diagram: `docs/diagrams/02-er-diagram.md`. All tables have RLS enabled. All ids are `uuid`. All tables have `created_at` and `updated_at` (timestamptz) unless noted.

## Enums
- `mood`: happy, calm, excited, grateful, tired, sad, anxious, loved
- `visibility`: only_me, selected_people, private_group
- `item_type`: text, photo, video, voice
- `member_role`: owner, contributor, viewer
- `member_status`: pending, accepted, declined, left, removed
- `plan`: free, plus, family

## Tables

### profiles
`id` (= auth.users.id), `display_name`, `interests text[]`, `timezone text`, `lock_enabled bool`.
RLS: a user reads and updates only their own row. (V2: a limited read of display_name for people sharing an accepted memory via a view or function, never the full row.)

### memories (one per owner per date)
`id`, `owner_id`, `memory_date date`, `title`, `mood`, `place_name`, `lat`, `lng`, `is_highlight bool`, `visibility` default only_me, `trip_id` nullable.
Constraint: unique (`owner_id`, `memory_date`). Index on (`owner_id`, `memory_date`). Generated `search tsvector` for title.
RLS:
- select: owner, or an accepted member (`can_access_memory(id, 'viewer')`)
- insert: `owner_id = auth.uid()`
- update, delete: owner only

### memory_items
`id`, `memory_id`, `author_id`, `type`, `body text` (text items), `storage_path` (media), `caption`, `duration_sec`, `size_bytes`, `sort_order`, generated `search tsvector` for body and caption.
RLS:
- select: anyone who can access the memory
- insert: `author_id = auth.uid()` and (owner or accepted contributor)
- update, delete: author only
Cascade: deleting a memory deletes its items (only the owner can delete a memory).

### memory_members (schema in V1, UI in V2)
`memory_id`, `user_id`, `role` (contributor or viewer), `status`, `invited_by`, `invited_at`, `responded_at`. Primary key (`memory_id`, `user_id`).
RLS:
- select: the owner of the memory, and the member themself
- insert, update (role/removal): owner only
- update status to accepted/declined/left: the invited user only
Nothing about the memory is visible to a pending member except the invitation itself.

### trips (V2)
`id`, `owner_id`, `title`, `start_date`, `end_date`, `cover_path`. RLS: owner (members of trip memories see only the memories shared with them).

### circles, circle_members, circle_prompts, circle_responses (V2)
Circles are small private groups. `circle_members` has an accepted/pending status. Prompts are weekly per circle. Responses: author writes and edits their own; all accepted members read.

### time_capsules (V3)
`id`, `author_id`, `unlock_at timestamptz`, `body`, `opened_at`. RLS: author only; content is not returned by any query before `unlock_at` (enforce in the policy or a function, not only in the UI).

### books (V3)
`id`, `owner_id`, `source_type` (trip or year), `source_id`, `layout` (classic, modern, scrapbook), `status`, `pdf_path`. RLS: owner only.

### subscriptions
`user_id`, `plan` default free, `renews_at`, `provider`, `provider_ref`. RLS: user reads own row; writes only through a verified server-side function (never from the client).

### notification_prefs
`user_id`, `daily_prompt bool`, `on_this_day bool`, `weekly_recap bool`, `circle_prompt bool`, `capsule bool`, `shared_activity bool`, `preferred_time time`. RLS: own row.

## Helper functions (security definer, fixed search_path)
- `can_access_memory(memory_id uuid, min_role member_role) returns bool`: true if owner, or accepted member with at least `min_role`.
- `is_memory_owner(memory_id uuid) returns bool`.

## Storage
- Bucket `media` (private). Path: `{owner_id}/{memory_id}/{item_id}.{ext}`.
- Storage policies: read if `can_access_memory` for the memory id in the path; write if owner or accepted contributor and the file name's item belongs to the caller; delete if author.
- Signed URLs: expiry about 10 minutes, requested on demand.

## Constraints and derived data
- Streak and heat-map levels are computed from counts of `memory_items` per `memory_date` (see FLOWS.md); do not store them.
- Storage used per user = sum of `size_bytes` of media items the user authored.
