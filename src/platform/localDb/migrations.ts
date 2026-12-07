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
