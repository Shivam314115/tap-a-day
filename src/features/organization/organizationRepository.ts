import { ILocalDb, localDb } from '@/src/platform/localDb';
import { crypto } from '@/src/platform/crypto';
import { syncMemoryFts } from '@/src/features/insights/ftsIndex';

export interface LocalTag {
  id: string;
  name: string;
  normalized_name: string;
  created_at: string;
}

export interface CollectionMembership {
  collectionId: string;
  memoryId: string;
  orderIndex: number;
  createdAt: string;
}

export interface LocalCollection {
  id: string;
  name: string;
  normalized_name: string;
  created_at: string;
  updated_at: string;
  memory_count?: number;
}

export interface TaggedMemory {
  memoryId: string;
  tag: string;
}

function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

export class OrganizationRepository {
  constructor(private db: ILocalDb = localDb) {}

  async listTags(): Promise<LocalTag[]> {
    return this.db.getAllAsync<LocalTag>(
      `SELECT * FROM local_tags ORDER BY normalized_name ASC`,
    );
  }

  async getAllCollectionMemberships(): Promise<CollectionMembership[]> {
    const rows = await this.db.getAllAsync<any>(
      `SELECT collection_id, memory_id, order_index, created_at FROM local_collection_memories`,
    );
    return rows.map((row) => ({
      collectionId: row.collection_id,
      memoryId: row.memory_id,
      orderIndex: Number(row.order_index) || 0,
      createdAt: row.created_at,
    }));
  }

  async getTagsForMemory(memoryId: string): Promise<string[]> {
    const relations = await this.db.getAllAsync<{ tag_id: string }>(
      `SELECT tag_id FROM local_memory_tags WHERE memory_id = ?`,
      [memoryId],
    );
    const tags = await this.listTags();
    const namesById = new Map(tags.map((tag) => [tag.id, tag.name]));
    return relations
      .map((relation) => namesById.get(relation.tag_id))
      .filter((name): name is string => Boolean(name));
  }

  async getAllTaggedMemories(): Promise<TaggedMemory[]> {
    const [relations, tags] = await Promise.all([
      this.db.getAllAsync<{ memory_id: string; tag_id: string }>(
        `SELECT memory_id, tag_id FROM local_memory_tags`,
      ),
      this.listTags(),
    ]);
    const namesById = new Map(tags.map((tag) => [tag.id, tag.name]));
    return relations.flatMap((relation) => {
      const name = namesById.get(relation.tag_id);
      return name ? [{ memoryId: relation.memory_id, tag: name }] : [];
    });
  }

  async setMemoryTags(memoryId: string, names: string[]): Promise<string[]> {
    const normalizedNames = new Map<string, string>();
    for (const input of names) {
      const name = input.trim().replace(/\s+/g, ' ').slice(0, 32);
      const normalized = normalizeName(name);
      if (normalized && !normalizedNames.has(normalized)) {
        normalizedNames.set(normalized, name);
      }
    }
    const uniqueNames = Array.from(normalizedNames.values()).slice(0, 12);
    const now = new Date().toISOString();
    await this.db.runAsync(`DELETE FROM local_memory_tags WHERE memory_id = ?`, [memoryId]);

    for (const name of uniqueNames) {
      const normalized = normalizeName(name);
      let tag = await this.db.getFirstAsync<LocalTag>(
        `SELECT * FROM local_tags WHERE normalized_name = ?`,
        [normalized],
      );
      if (!tag) {
        tag = {
          id: crypto.generateUUID(),
          name,
          normalized_name: normalized,
          created_at: now,
        };
        await this.db.runAsync(
          `INSERT INTO local_tags (id, name, normalized_name, created_at) VALUES (?, ?, ?, ?)`,
          [tag.id, tag.name, tag.normalized_name, tag.created_at],
        );
      }
      await this.db.runAsync(
        `INSERT OR REPLACE INTO local_memory_tags (id, memory_id, tag_id, created_at) VALUES (?, ?, ?, ?)`,
        [`${memoryId}_${tag.id}`, memoryId, tag.id, now],
      );
    }

    await syncMemoryFts(this.db, memoryId);
    return uniqueNames;
  }

  async createCollection(name: string): Promise<LocalCollection | null> {
    const cleaned = name.trim().replace(/\s+/g, ' ').slice(0, 48);
    const normalized = normalizeName(cleaned);
    if (!normalized) return null;

    const existing = await this.db.getFirstAsync<LocalCollection>(
      `SELECT * FROM local_collections WHERE normalized_name = ?`,
      [normalized],
    );
    if (existing) return existing;

    const now = new Date().toISOString();
    const collection = {
      id: crypto.generateUUID(),
      name: cleaned,
      normalized_name: normalized,
      created_at: now,
      updated_at: now,
      memory_count: 0,
    };
    await this.db.runAsync(
      `INSERT INTO local_collections (id, name, normalized_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
      [collection.id, collection.name, collection.normalized_name, now, now],
    );
    return collection;
  }

  async listCollections(): Promise<LocalCollection[]> {
    const collections = await this.db.getAllAsync<LocalCollection>(
      `SELECT * FROM local_collections ORDER BY name ASC`,
    );
    const memberships = await this.db.getAllAsync<{ collection_id: string }>(
      `SELECT collection_id FROM local_collection_memories`,
    );
    const counts = new Map<string, number>();
    memberships.forEach(({ collection_id }) => {
      counts.set(collection_id, (counts.get(collection_id) ?? 0) + 1);
    });
    return collections.map((collection) => ({
      ...collection,
      memory_count: counts.get(collection.id) ?? 0,
    }));
  }

  async addMemoryToCollection(collectionId: string, memoryId: string): Promise<void> {
    const now = new Date().toISOString();
    await this.db.runAsync(
      `INSERT OR REPLACE INTO local_collection_memories (id, collection_id, memory_id, order_index, created_at) VALUES (?, ?, ?, ?, ?)`,
      [`${collectionId}_${memoryId}`, collectionId, memoryId, 0, now],
    );
  }

  async removeMemoryFromCollection(collectionId: string, memoryId: string): Promise<void> {
    await this.db.runAsync(
      `DELETE FROM local_collection_memories WHERE collection_id = ? AND memory_id = ?`,
      [collectionId, memoryId],
    );
  }

  async getMemoryIdsForCollection(collectionId: string): Promise<string[]> {
    const rows = await this.db.getAllAsync<{ memory_id: string }>(
      `SELECT memory_id FROM local_collection_memories WHERE collection_id = ?`,
      [collectionId],
    );
    return rows.map((row) => row.memory_id);
  }

  async getCollectionIdsForMemory(memoryId: string): Promise<string[]> {
    const rows = await this.db.getAllAsync<{ collection_id: string }>(
      `SELECT collection_id FROM local_collection_memories WHERE memory_id = ?`,
      [memoryId],
    );
    return rows.map((row) => row.collection_id);
  }

  async deleteCollection(collectionId: string): Promise<void> {
    await this.db.runAsync(
      `DELETE FROM local_collection_memories WHERE collection_id = ?`,
      [collectionId],
    );
    await this.db.runAsync(`DELETE FROM local_collections WHERE id = ?`, [collectionId]);
  }
}

export const organizationRepository = new OrganizationRepository();
