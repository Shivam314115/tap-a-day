import { InMemoryDatabase } from '@/src/platform/localDb/inMemoryDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import { LocalMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { VoiceTranscriptionQueue } from '../transcriptionQueue';
import { registerVoiceAsrBridge, voiceAsr } from '@/src/platform/voiceAsr';
import {
  buildJournalDocuments,
  retrieveRelevantPassagesWithFts,
} from '@/src/features/insights/ragRetriever';

describe('VoiceTranscriptionQueue & transcript search (Phase 2.3)', () => {
  let db: InMemoryDatabase;
  let repo: LocalMemoryRepository;

  beforeEach(async () => {
    db = new InMemoryDatabase();
    await runLocalMigrations(db);
    repo = new LocalMemoryRepository(db);
    registerVoiceAsrBridge(null);
    jest.restoreAllMocks();
  });

  afterEach(() => {
    registerVoiceAsrBridge(null);
  });

  it('skips queue work gracefully when voice ASR is unsupported on device', async () => {
    const queue = new VoiceTranscriptionQueue(repo);
    const res = await queue.processPendingQueue();
    expect(res).toEqual({ processed: 0, succeeded: 0, failed: 0 });
  });

  it('transcribes queued voice items via bridge and makes transcript searchable and RAG-retrievable', async () => {
    const now = '2026-12-08T10:00:00Z';
    await repo.saveMemory({
      id: 'mem-voice-1',
      owner_id: 'local-user',
      date: '2026-12-08',
      title: 'Walk recording',
      mood: 'calm',
      is_highlight: false,
      sync_status: 'synced',
      created_at: now,
      updated_at: now,
    });
    await repo.saveItem({
      id: 'item-voice-1',
      memory_id: 'mem-voice-1',
      item_type: 'voice',
      text_content: 'Morning memo',
      media_path: 'file:///voice/memo1.m4a',
      latitude: null,
      longitude: null,
      place_name: null,
      duration_sec: 18,
      transcript_status: 'pending',
      order_index: 0,
      sync_status: 'synced',
      created_at: now,
      updated_at: now,
    });

    registerVoiceAsrBridge({
      transcribeFileAsync: async () => 'Picked up lavender honey from the Sunday farmers market.',
    });
    jest.spyOn(voiceAsr, 'isModelDownloaded').mockResolvedValue(true);

    const runSpy = jest.spyOn(db, 'runAsync');
    const queue = new VoiceTranscriptionQueue(repo);
    const res = await queue.processPendingQueue();
    expect(res).toEqual({ processed: 1, succeeded: 1, failed: 0 });

    const updated = await repo.getItemById('item-voice-1');
    expect(updated?.transcript_status).toBe('done');
    expect(updated?.transcript_text).toContain('lavender honey');

    const ftsSyncCall = runSpy.mock.calls.find(
      ([sql]) => typeof sql === 'string' && sql.includes('INSERT INTO local_memory_fts'),
    );
    expect(ftsSyncCall).toBeDefined();
    expect(ftsSyncCall?.[0]).toContain('i.transcript_text');
    expect(ftsSyncCall?.[1]).toEqual(['mem-voice-1']);

    const docs = buildJournalDocuments(
      [
        {
          id: 'mem-voice-1',
          owner_id: 'local-user',
          date: '2026-12-08',
          title: 'Walk recording',
          mood: 'calm',
          is_highlight: false,
          sync_status: 'synced',
          created_at: now,
          updated_at: now,
        },
      ],
      new Map([['mem-voice-1', [updated!]]]),
    );
    const rag = await retrieveRelevantPassagesWithFts(
      db,
      'What did I pick up from the market?',
      docs,
      1800,
      5,
    );
    expect(rag.passages.map((p) => p.memoryId)).toContain('mem-voice-1');
  });
});
