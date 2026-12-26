import { ILocalDb, localDb } from './index';

export interface LocalMigration {
  id: number;
  name: string;
  up: (db: ILocalDb) => Promise<void>;
}

export const MIGRATIONS: LocalMigration[] = [
  {
    id: 1,
    name: '001_initial_local_schema',
    up: async (db: ILocalDb) => {
      // 1. local_memories table
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS local_memories (
          id TEXT PRIMARY KEY,
          owner_id TEXT NOT NULL,
          date TEXT NOT NULL UNIQUE,
          title TEXT,
          mood TEXT,
          place_name TEXT,
          latitude REAL,
          longitude REAL,
          is_highlight INTEGER NOT NULL DEFAULT 0,
          sync_status TEXT NOT NULL DEFAULT 'synced',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `);

      // 2. local_memory_items table
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS local_memory_items (
          id TEXT PRIMARY KEY,
          memory_id TEXT NOT NULL,
          item_type TEXT NOT NULL,
          text_content TEXT,
          media_path TEXT,
          latitude REAL,
          longitude REAL,
          place_name TEXT,
          order_index INTEGER NOT NULL DEFAULT 0,
          sync_status TEXT NOT NULL DEFAULT 'synced',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `);

      // 3. local_drafts table
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS local_drafts (
          id TEXT PRIMARY KEY,
          date TEXT NOT NULL UNIQUE,
          title TEXT,
          mood TEXT,
          text_content TEXT,
          is_highlight INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL
        )
      `);

      // 4. sync_queue table
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS sync_queue (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          entity_type TEXT NOT NULL,
          entity_id TEXT NOT NULL,
          operation TEXT NOT NULL,
          payload TEXT NOT NULL,
          attempts INTEGER NOT NULL DEFAULT 0,
          last_error TEXT,
          created_at TEXT NOT NULL
        )
      `);
    },
  },
  {
    id: 2,
    name: '002_photo_uploads_schema',
    up: async (db: ILocalDb) => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS local_media_uploads (
          id TEXT PRIMARY KEY,
          item_id TEXT NOT NULL,
          memory_id TEXT NOT NULL,
          local_uri TEXT NOT NULL,
          storage_path TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending',
          size_bytes INTEGER NOT NULL DEFAULT 0,
          error TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `);
    },
  },
  {
    id: 3,
    name: '003_add_place_to_local_memories',
    up: async (db: ILocalDb) => {
      try {
        await db.execAsync('ALTER TABLE local_memories ADD COLUMN place_name TEXT;');
      } catch {
        // Column may already exist
      }
      try {
        await db.execAsync('ALTER TABLE local_memories ADD COLUMN latitude REAL;');
      } catch {
        // Column may already exist
      }
      try {
        await db.execAsync('ALTER TABLE local_memories ADD COLUMN longitude REAL;');
      } catch {
        // Column may already exist
      }
    },
  },
  {
    id: 4,
    name: '004_performance_indexes',
    up: async (db: ILocalDb) => {
      await db.execAsync(`
        CREATE INDEX IF NOT EXISTS idx_local_memories_date ON local_memories(date);
        CREATE INDEX IF NOT EXISTS idx_local_memories_owner ON local_memories(owner_id);
        CREATE INDEX IF NOT EXISTS idx_local_memory_items_memory_id ON local_memory_items(memory_id);
        CREATE INDEX IF NOT EXISTS idx_local_media_uploads_memory_id ON local_media_uploads(memory_id);
        CREATE INDEX IF NOT EXISTS idx_local_media_uploads_status ON local_media_uploads(status);
        CREATE INDEX IF NOT EXISTS idx_sync_queue_entity ON sync_queue(entity_type, entity_id);
      `);
    },
  },
  {
    id: 5,
    name: '005_local_first_media_and_video',
    up: async (db: ILocalDb) => {
      const addColumnIfMissing = async (sql: string) => {
        try {
          await db.execAsync(sql);
        } catch {
          // Column may already exist on fresh installs
        }
      };

      await addColumnIfMissing('ALTER TABLE local_memory_items ADD COLUMN duration_sec INTEGER;');
      await addColumnIfMissing('ALTER TABLE local_memory_items ADD COLUMN size_bytes INTEGER NOT NULL DEFAULT 0;');
      await addColumnIfMissing('ALTER TABLE local_memory_items ADD COLUMN mime_type TEXT;');
      await addColumnIfMissing("ALTER TABLE local_memory_items ADD COLUMN media_source TEXT NOT NULL DEFAULT 'app_folder';");
      await addColumnIfMissing('ALTER TABLE local_memory_items ADD COLUMN external_asset_id TEXT;');
      await addColumnIfMissing('ALTER TABLE local_memory_items ADD COLUMN thumbnail_path TEXT;');
      await addColumnIfMissing('ALTER TABLE local_memory_items ADD COLUMN sha256 TEXT;');

      await db.execAsync(`
        CREATE INDEX IF NOT EXISTS idx_local_memory_items_asset ON local_memory_items(external_asset_id);
      `);
    },
  },
  {
    id: 6,
    name: '006_ai_ocr_and_insights_cache',
    up: async (db: ILocalDb) => {
      const addColumnIfMissing = async (sql: string) => {
        try {
          await db.execAsync(sql);
        } catch {
          // Column may already exist on fresh installs
        }
      };

      await addColumnIfMissing('ALTER TABLE local_memory_items ADD COLUMN ocr_text TEXT;');
      await addColumnIfMissing(
        "ALTER TABLE local_memory_items ADD COLUMN ocr_status TEXT NOT NULL DEFAULT 'none';",
      );
      await addColumnIfMissing('ALTER TABLE local_memory_items ADD COLUMN ocr_updated_at TEXT;');

      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS local_ai_summaries (
          id TEXT PRIMARY KEY,
          period_type TEXT NOT NULL,
          period_key TEXT NOT NULL,
          summary_text TEXT NOT NULL,
          source_fingerprint TEXT NOT NULL,
          engine TEXT NOT NULL DEFAULT 'extractive',
          model_id TEXT,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_local_memory_items_ocr_status ON local_memory_items(ocr_status);
        CREATE UNIQUE INDEX IF NOT EXISTS idx_local_ai_summaries_period ON local_ai_summaries(period_type, period_key);
      `);
    },
  },
  {
    id: 7,
    name: '007_canvas_tasks_habits_and_image_context',
    up: async (db: ILocalDb) => {
      const addColumnIfMissing = async (sql: string) => {
        try {
          await db.execAsync(sql);
        } catch {
          // Column may already exist
        }
      };

      await addColumnIfMissing('ALTER TABLE local_memory_items ADD COLUMN ai_context TEXT;');
      await addColumnIfMissing('ALTER TABLE local_memory_items ADD COLUMN pos_x REAL;');
      await addColumnIfMissing('ALTER TABLE local_memory_items ADD COLUMN pos_y REAL;');
      await addColumnIfMissing('ALTER TABLE local_memory_items ADD COLUMN item_meta TEXT;');

      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS local_tasks (
          id TEXT PRIMARY KEY,
          memory_date TEXT NOT NULL,
          title TEXT NOT NULL,
          is_completed INTEGER NOT NULL DEFAULT 0,
          habit_key TEXT,
          order_index INTEGER NOT NULL DEFAULT 0,
          completed_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS local_habits (
          id TEXT PRIMARY KEY,
          habit_key TEXT NOT NULL UNIQUE,
          label TEXT NOT NULL,
          target_per_week INTEGER NOT NULL DEFAULT 7,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_local_tasks_date ON local_tasks(memory_date);
        CREATE INDEX IF NOT EXISTS idx_local_tasks_habit ON local_tasks(habit_key);
      `);
    },
  },
  {
    id: 8,
    name: '008_memory_organization',
    up: async (db: ILocalDb) => {
      try {
        await db.execAsync(
          'ALTER TABLE local_memories ADD COLUMN is_pinned INTEGER NOT NULL DEFAULT 0;',
        );
      } catch {
        // The column may already exist on a database created from a newer schema.
      }

      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS local_tags (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          normalized_name TEXT NOT NULL UNIQUE,
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS local_memory_tags (
          id TEXT PRIMARY KEY,
          memory_id TEXT NOT NULL,
          tag_id TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS local_collections (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          normalized_name TEXT NOT NULL UNIQUE,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS local_collection_memories (
          id TEXT PRIMARY KEY,
          collection_id TEXT NOT NULL,
          memory_id TEXT NOT NULL,
          order_index INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_local_memory_tags_memory ON local_memory_tags(memory_id);
        CREATE INDEX IF NOT EXISTS idx_local_memory_tags_tag ON local_memory_tags(tag_id);
        CREATE INDEX IF NOT EXISTS idx_local_collection_memories_collection ON local_collection_memories(collection_id);
        CREATE INDEX IF NOT EXISTS idx_local_collection_memories_memory ON local_collection_memories(memory_id);
      `);
    },
  },
  {
    id: 9,
    name: '009_fts5_and_ai_settings',
    up: async (db: ILocalDb) => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS local_app_settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);

      try {
        await db.execAsync(`
          CREATE VIRTUAL TABLE IF NOT EXISTS local_memory_fts USING fts5(
            memory_id UNINDEXED,
            date UNINDEXED,
            title,
            body_text,
            ocr_text,
            place_name,
            mood,
            tags_text,
            tokenize='unicode61'
          );
        `);

        // Backfill existing memories into FTS5 index
        await db.execAsync(`
          DELETE FROM local_memory_fts;
          INSERT INTO local_memory_fts (memory_id, date, title, body_text, ocr_text, place_name, mood, tags_text)
          SELECT
            m.id,
            m.date,
            COALESCE(m.title, ''),
            COALESCE((SELECT GROUP_CONCAT(i.text_content, ' ') FROM local_memory_items i WHERE i.memory_id = m.id AND i.text_content IS NOT NULL), ''),
            COALESCE((SELECT GROUP_CONCAT(COALESCE(i.ocr_text, '') || ' ' || COALESCE(i.ai_context, ''), ' ') FROM local_memory_items i WHERE i.memory_id = m.id AND (i.ocr_text IS NOT NULL OR i.ai_context IS NOT NULL)), ''),
            COALESCE(m.place_name, ''),
            COALESCE(m.mood, ''),
            COALESCE((SELECT GROUP_CONCAT(t.name, ' ') FROM local_memory_tags mt JOIN local_tags t ON t.id = mt.tag_id WHERE mt.memory_id = m.id), '')
          FROM local_memories m;
        `);
      } catch {
        // InMemoryDatabase does not implement FTS5 virtual tables; BM25 JS fallback handles test mocks cleanly.
      }
    },
  },
  {
    id: 10,
    name: '010_voice_transcripts',
    up: async (db: ILocalDb) => {
      const addColumnIfMissing = async (sql: string) => {
        try {
          await db.execAsync(sql);
        } catch {
          // Column may already exist
        }
      };
      await addColumnIfMissing('ALTER TABLE local_memory_items ADD COLUMN transcript_text TEXT;');
      await addColumnIfMissing(
        "ALTER TABLE local_memory_items ADD COLUMN transcript_status TEXT NOT NULL DEFAULT 'none';",
      );
      await addColumnIfMissing('ALTER TABLE local_memory_items ADD COLUMN transcript_updated_at TEXT;');
      await db.execAsync(
        `CREATE INDEX IF NOT EXISTS idx_local_memory_items_transcript_status ON local_memory_items(transcript_status);`,
      );
    },
  },
  {
    id: 11,
    name: '011_retention_features',
    up: async (db: ILocalDb) => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS local_capsules (
          id TEXT PRIMARY KEY,
          memory_id TEXT NOT NULL UNIQUE,
          unlock_date TEXT NOT NULL,
          sealed_at TEXT NOT NULL,
          unlocked_at TEXT,
          hint TEXT,
          notification_id TEXT
        );
        CREATE INDEX IF NOT EXISTS idx_local_capsules_unlock_date ON local_capsules(unlock_date);

        CREATE TABLE IF NOT EXISTS local_chapters (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          start_date TEXT NOT NULL,
          end_date TEXT NOT NULL,
          preset_key TEXT,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS local_cringe_proud (
          id TEXT PRIMARY KEY,
          memory_id TEXT NOT NULL UNIQUE,
          verdict TEXT NOT NULL,
          reviewed_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS local_seals (
          seal_key TEXT PRIMARY KEY,
          unlocked_at TEXT NOT NULL,
          trigger_memory_id TEXT
        );

        CREATE TABLE IF NOT EXISTS local_focus_sessions (
          id TEXT PRIMARY KEY,
          date TEXT NOT NULL,
          duration_sec INTEGER NOT NULL,
          label TEXT,
          photo_uri TEXT,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS local_geofence_regions (
          id TEXT PRIMARY KEY,
          place_name TEXT NOT NULL,
          latitude REAL NOT NULL,
          longitude REAL NOT NULL,
          radius_m INTEGER NOT NULL DEFAULT 150,
          enabled INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL
        );
      `);
    },
  },
  {
    id: 12,
    name: '012_capture_and_packs',
    up: async (db: ILocalDb) => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS local_inbox_items (
          id TEXT PRIMARY KEY,
          source_kind TEXT NOT NULL,
          content_type TEXT NOT NULL,
          raw_text TEXT,
          url TEXT,
          url_host TEXT,
          url_provider TEXT,
          user_title TEXT,
          media_path TEXT,
          ocr_text TEXT,
          status TEXT NOT NULL DEFAULT 'pending',
          filed_date TEXT,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_local_inbox_status ON local_inbox_items(status);

        CREATE TABLE IF NOT EXISTS local_aesthetic_packs (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          manifest_json TEXT NOT NULL,
          is_active INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        );
      `);
    },
  },
  {
    id: 13,
    name: '013_color_cache',
    up: async (db: ILocalDb) => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS local_photo_colors (
          item_id TEXT PRIMARY KEY,
          memory_date TEXT NOT NULL,
          dominant_color TEXT NOT NULL,
          r INTEGER NOT NULL,
          g INTEGER NOT NULL,
          b INTEGER NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_local_photo_colors_date ON local_photo_colors(memory_date);
      `);
    },
  },
  {
    id: 14,
    name: '014_search_indexes_and_task_fts',
    up: async (db: ILocalDb) => {
      await db.execAsync(`
        CREATE INDEX IF NOT EXISTS idx_local_memories_mood ON local_memories(mood);
        CREATE INDEX IF NOT EXISTS idx_local_memories_highlight_date ON local_memories(is_highlight, date DESC);
        CREATE INDEX IF NOT EXISTS idx_local_memory_items_memory_order ON local_memory_items(memory_id, order_index ASC);
        CREATE INDEX IF NOT EXISTS idx_local_tasks_updated ON local_tasks(updated_at);
      `);

      try {
        await db.execAsync(`
          DELETE FROM local_memory_fts;
          INSERT INTO local_memory_fts (memory_id, date, title, body_text, ocr_text, place_name, mood, tags_text)
          SELECT
            m.id,
            m.date,
            COALESCE(m.title, ''),
            TRIM(
              COALESCE((SELECT GROUP_CONCAT(COALESCE(i.text_content, '') || ' ' || COALESCE(i.transcript_text, ''), ' ') FROM local_memory_items i WHERE i.memory_id = m.id AND (i.text_content IS NOT NULL OR i.transcript_text IS NOT NULL)), '')
              || ' ' ||
              COALESCE((SELECT GROUP_CONCAT(tk.title, ' ') FROM local_tasks tk WHERE tk.memory_date = m.date), '')
            ),
            COALESCE((SELECT GROUP_CONCAT(COALESCE(i.ocr_text, '') || ' ' || COALESCE(i.ai_context, ''), ' ') FROM local_memory_items i WHERE i.memory_id = m.id AND (i.ocr_text IS NOT NULL OR i.ai_context IS NOT NULL)), ''),
            COALESCE(m.place_name, ''),
            COALESCE(m.mood, ''),
            COALESCE((SELECT GROUP_CONCAT(t.name, ' ') FROM local_memory_tags mt JOIN local_tags t ON t.id = mt.tag_id WHERE mt.memory_id = m.id), '')
          FROM local_memories m;
        `);
      } catch {
        // Non-FTS5 fallback (InMemoryDatabase in tests)
      }
    },
  },
  {
    id: 15,
    name: '015_background_job_queue',
    up: async (db: ILocalDb) => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS local_background_jobs (
          id TEXT PRIMARY KEY,
          job_type TEXT NOT NULL,
          entity_id TEXT NOT NULL,
          payload_json TEXT,
          status TEXT NOT NULL DEFAULT 'pending',
          attempts INTEGER NOT NULL DEFAULT 0,
          max_attempts INTEGER NOT NULL DEFAULT 3,
          error_message TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_local_jobs_status_created ON local_background_jobs(status, created_at ASC);
        CREATE INDEX IF NOT EXISTS idx_local_jobs_type_entity ON local_background_jobs(job_type, entity_id);
      `);
    },
  },
  {
    id: 16,
    name: '016_shared_trips_and_face_contacts',
    up: async (db: ILocalDb) => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS local_shared_groups (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          symmetric_key_ref TEXT NOT NULL,
          created_at TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'active'
        );
        CREATE INDEX IF NOT EXISTS idx_local_shared_groups_status
          ON local_shared_groups(status, expires_at);

        CREATE TABLE IF NOT EXISTS local_shared_group_members (
          group_id TEXT NOT NULL,
          member_id TEXT NOT NULL,
          display_name TEXT NOT NULL,
          joined_at TEXT NOT NULL,
          PRIMARY KEY (group_id, member_id)
        );
        CREATE INDEX IF NOT EXISTS idx_local_shared_members_group
          ON local_shared_group_members(group_id);

        CREATE TABLE IF NOT EXISTS local_shared_transfers (
          transfer_id TEXT PRIMARY KEY,
          group_id TEXT NOT NULL,
          sender_member_id TEXT NOT NULL,
          local_media_uri TEXT,
          direction TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending',
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_local_shared_transfers_group
          ON local_shared_transfers(group_id, status, created_at);

        CREATE TABLE IF NOT EXISTS local_face_contacts (
          contact_id TEXT PRIMARY KEY,
          display_name TEXT NOT NULL,
          embedding_json TEXT NOT NULL,
          consent_granted_at TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
      `);
    },
  },
];

export async function runLocalMigrations(db: ILocalDb = localDb): Promise<void> {
  if (db.init) {
    await db.init();
  }

  // Ensure migrations tracking table exists
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS local_migrations (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      applied_at TEXT NOT NULL
    )
  `);

  const appliedRows = await db.getAllAsync<{ id: number; name: string }>(
    'SELECT id, name FROM local_migrations ORDER BY id ASC',
  );
  const appliedIds = new Set(appliedRows.map((r) => r.id));

  for (const migration of MIGRATIONS) {
    if (!appliedIds.has(migration.id)) {
      await migration.up(db);
      await db.runAsync(
        'INSERT INTO local_migrations (id, name, applied_at) VALUES (?, ?, ?)',
        [migration.id, migration.name, new Date().toISOString()],
      );
    }
  }
}
