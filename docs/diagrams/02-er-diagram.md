# Entity-relationship diagram

```mermaid
erDiagram
  PROFILES ||--o{ MEMORIES : owns
  PROFILES ||--o{ MEMORY_ITEMS : authors
  PROFILES ||--o{ MEMORY_MEMBERS : participates
  PROFILES ||--o{ TRIPS : owns
  PROFILES ||--o{ CIRCLES : owns
  PROFILES ||--o{ TIME_CAPSULES : writes
  PROFILES ||--o{ BOOKS : builds
  PROFILES ||--o| SUBSCRIPTIONS : has
  PROFILES ||--o| NOTIFICATION_PREFS : configures
  MEMORIES ||--o{ MEMORY_ITEMS : contains
  MEMORIES ||--o{ MEMORY_MEMBERS : shared_with
  TRIPS ||--o{ MEMORIES : groups
  CIRCLES ||--o{ CIRCLE_MEMBERS : has
  CIRCLES ||--o{ CIRCLE_PROMPTS : weekly
  CIRCLE_PROMPTS ||--o{ CIRCLE_RESPONSES : answered_by
  BOOKS }o--|| TRIPS : built_from

  PROFILES {
    uuid id PK
    text display_name
    text_array interests
    text timezone
    bool lock_enabled
  }
  MEMORIES {
    uuid id PK
    uuid owner_id FK
    date memory_date
    text title
    text mood
    text place_name
    float lat
    float lng
    bool is_highlight
    text visibility
    uuid trip_id FK
  }
  MEMORY_ITEMS {
    uuid id PK
    uuid memory_id FK
    uuid author_id FK
    text type
    text body
    text storage_path
    text caption
    int duration_sec
    int size_bytes
    int sort_order
  }
  MEMORY_MEMBERS {
    uuid memory_id FK
    uuid user_id FK
    text role
    text status
    uuid invited_by
    timestamptz invited_at
    timestamptz responded_at
  }
  TRIPS {
    uuid id PK
    uuid owner_id FK
    text title
    date start_date
    date end_date
    text cover_path
  }
  CIRCLES {
    uuid id PK
    uuid owner_id FK
    text name
  }
  CIRCLE_MEMBERS {
    uuid circle_id FK
    uuid user_id FK
  }
  CIRCLE_PROMPTS {
    uuid id PK
    uuid circle_id FK
    text prompt
    date week_of
  }
  CIRCLE_RESPONSES {
    uuid id PK
    uuid prompt_id FK
    uuid author_id FK
    text body
  }
  TIME_CAPSULES {
    uuid id PK
    uuid author_id FK
    timestamptz unlock_at
    bool opened
  }
  BOOKS {
    uuid id PK
    uuid owner_id FK
    uuid trip_id FK
    text layout
    text status
  }
  SUBSCRIPTIONS {
    uuid user_id PK
    text plan
    timestamptz renews_at
  }
  NOTIFICATION_PREFS {
    uuid user_id PK
    bool daily_prompt
    bool on_this_day
    bool weekly_recap
    bool circle_prompt
    bool capsule
    bool shared_activity
    time preferred_time
  }
```

Constraints: unique (owner_id, memory_date); mood is one of happy, calm, excited, grateful, tired, sad, anxious, loved; visibility is only_me, selected_people or private_group; role is owner, contributor or viewer; member status is pending, accepted, declined, left or removed.
