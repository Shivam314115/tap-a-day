import { LocalMemory, LocalMemoryItem, LocalItemType, localMemoryRepository, LocalMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { taskRepository, TaskRepository, LocalTask, LocalHabit } from '@/src/features/tasks/taskRepository';
import {
  organizationRepository,
  OrganizationRepository,
  LocalTag,
  LocalCollection,
  TaggedMemory,
  CollectionMembership,
} from '@/src/features/organization/organizationRepository';

export interface RestoreResult {
  success: boolean;
  importedMemories: number;
  skippedExistingDates: number;
  importedItems: number;
  importedTasks: number;
  error?: string;
}

interface LocalBackupArchive {
  manifest: { appName: string; version?: string };
  memories: LocalMemory[];
  items: LocalMemoryItem[];
  tasks?: LocalTask[];
  habits?: LocalHabit[];
  tags?: LocalTag[];
  taggedMemories?: TaggedMemory[];
  collections?: LocalCollection[];
  collectionMemberships?: CollectionMembership[];
}

export interface RestoreDependencies {
  memoryRepo?: LocalMemoryRepository;
  taskRepo?: TaskRepository;
  organizationRepo?: OrganizationRepository;
}

function parseArchive(contents: string): LocalBackupArchive | null {
  try {
    const parsed = JSON.parse(contents) as Partial<LocalBackupArchive>;
    if (
      parsed.manifest?.appName !== 'Tap a Day' ||
      !Array.isArray(parsed.memories) ||
      !Array.isArray(parsed.items)
    ) {
      return null;
    }
    return {
      manifest: parsed.manifest,
      memories: parsed.memories,
      items: parsed.items,
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      habits: Array.isArray(parsed.habits) ? parsed.habits : [],
      tags: Array.isArray(parsed.tags) ? parsed.tags : [],
      taggedMemories: Array.isArray(parsed.taggedMemories) ? parsed.taggedMemories : [],
      collections: Array.isArray(parsed.collections) ? parsed.collections : [],
      collectionMemberships: Array.isArray(parsed.collectionMemberships)
        ? parsed.collectionMemberships
        : [],
    };
  } catch {
    return null;
  }
}

function validMemory(memory: LocalMemory): boolean {
  return Boolean(
    memory &&
      typeof memory.id === 'string' &&
      typeof memory.owner_id === 'string' &&
      typeof memory.date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(memory.date) &&
      !Number.isNaN(Date.parse(memory.date)) &&
      typeof memory.created_at === 'string' &&
      typeof memory.updated_at === 'string',
  );
}

function normalizeItem(item: LocalMemoryItem, importedIds: Set<string>): LocalMemoryItem | null {
  const itemTypes: LocalItemType[] = ['text', 'photo', 'video', 'voice', 'place'];
  if (
    !item ||
    typeof item.id !== 'string' ||
    typeof item.memory_id !== 'string' ||
    !importedIds.has(item.memory_id) ||
    !itemTypes.includes(item.item_type)
  ) {
    return null;
  }
  const now = new Date().toISOString();
  return {
    ...item,
    text_content: typeof item.text_content === 'string' ? item.text_content : null,
    media_path: typeof item.media_path === 'string' ? item.media_path : null,
    latitude: typeof item.latitude === 'number' ? item.latitude : null,
    longitude: typeof item.longitude === 'number' ? item.longitude : null,
    place_name: typeof item.place_name === 'string' ? item.place_name : null,
    order_index: Number(item.order_index) || 0,
    sync_status: 'synced',
    created_at: typeof item.created_at === 'string' ? item.created_at : now,
    updated_at: typeof item.updated_at === 'string' ? item.updated_at : now,
  };
}

/**
 * Merges a local JSON archive without replacing any existing day. Media files
 * are not bundled by the JSON export; stored paths are retained as references.
 */
export async function restoreUserDataArchive(
  contents: string,
  dependencies: RestoreDependencies = {},
): Promise<RestoreResult> {
  const archive = parseArchive(contents);
  if (!archive) {
    return {
      success: false,
      importedMemories: 0,
      skippedExistingDates: 0,
      importedItems: 0,
      importedTasks: 0,
      error: 'This file is not a valid Tap a Day JSON archive.',
    };
  }

  const memoryRepo = dependencies.memoryRepo ?? localMemoryRepository;
  const taskRepo = dependencies.taskRepo ?? taskRepository;
  const organizationRepo = dependencies.organizationRepo ?? organizationRepository;
  const validMemories = archive.memories.filter(validMemory);
  let importedMemories = 0;
  let skippedExistingDates = 0;
  let importedItems = 0;
  let importedTasks = 0;
  const importedIds = new Set<string>();
  const importedDates = new Set<string>();

  try {
    for (const memory of validMemories) {
      const existing = await memoryRepo.getMemoryByDate(memory.date);
      if (existing) {
        skippedExistingDates++;
        continue;
      }
      await memoryRepo.saveMemory({ ...memory, sync_status: 'synced' });
      importedMemories++;
      importedIds.add(memory.id);
      importedDates.add(memory.date);
    }

    for (const rawItem of archive.items) {
      const item = normalizeItem(rawItem, importedIds);
      if (!item) continue;
      await memoryRepo.saveItem(item);
      importedItems++;
    }

    for (const habit of archive.habits ?? []) {
      if (habit?.habit_key && habit?.id && habit?.label) {
        await taskRepo.restoreHabit(habit);
      }
    }
    const currentTasksByDate = new Map<string, Set<string>>();
    for (const task of archive.tasks ?? []) {
      if (!task?.id || !task?.title || !importedDates.has(task.memory_date)) continue;
      const existingTitles = currentTasksByDate.get(task.memory_date) ?? new Set<string>();
      if (existingTitles.has(task.title.toLocaleLowerCase())) continue;
      existingTitles.add(task.title.toLocaleLowerCase());
      currentTasksByDate.set(task.memory_date, existingTitles);
      await taskRepo.restoreTask(task);
      importedTasks++;
    }

    const tagsByMemory = new Map<string, string[]>();
    for (const entry of archive.taggedMemories ?? []) {
      if (!entry || !importedIds.has(entry.memoryId) || !entry.tag?.trim()) continue;
      const memoryTags = tagsByMemory.get(entry.memoryId) ?? [];
      memoryTags.push(entry.tag);
      tagsByMemory.set(entry.memoryId, memoryTags);
    }
    for (const [memoryId, tags] of tagsByMemory) {
      await organizationRepo.setMemoryTags(memoryId, tags);
    }

    const collectionIds = new Map<string, string>();
    for (const collection of archive.collections ?? []) {
      if (!collection?.id || !collection.name) continue;
      const created = await organizationRepo.createCollection(collection.name);
      if (created) collectionIds.set(collection.id, created.id);
    }
    for (const membership of archive.collectionMemberships ?? []) {
      if (!membership) continue;
      const collectionId = collectionIds.get(membership.collectionId);
      if (collectionId && importedIds.has(membership.memoryId)) {
        await organizationRepo.addMemoryToCollection(collectionId, membership.memoryId);
      }
    }

    return {
      success: true,
      importedMemories,
      skippedExistingDates,
      importedItems,
      importedTasks,
    };
  } catch (error) {
    return {
      success: false,
      importedMemories,
      skippedExistingDates,
      importedItems,
      importedTasks,
      error: error instanceof Error ? error.message : 'Could not restore archive.',
    };
  }
}
