import { InMemoryDatabase } from '@/src/platform/localDb/inMemoryDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import { LocalMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { StatsService } from '../statsService';
import { QA_DRAFT_LABEL, SummarizerEngine } from '../summarizerEngine';
import { useAiSettingsStore } from '@/src/features/aiActions/aiSettingsStore';

interface FixtureMemory {
  id: string;
  date: string;
  title: string;
  mood: string;
  place: string;
  body: string;
  ocr?: string;
}

const FIXTURE_MEMORIES: FixtureMemory[] = [
  { id: 'f01', date: '2026-03-04', title: 'Kyoto Garden Walk', mood: 'calm', place: 'Botanical Garden', body: 'Walked beneath bamboo arches and drank roasted hojicha tea.' },
  { id: 'f02', date: '2026-03-14', title: 'Sourdough Starter Day', mood: 'happy', place: 'Home Kitchen', body: 'Baked rosemary olive oil focaccia and shared loaves with neighbors.' },
  { id: 'f03', date: '2026-03-22', title: 'Dentist Visit', mood: 'tired', place: 'Mission Dental', body: 'Routine cleaning finished quickly; picked up fluoride rinse.', ocr: 'MISSION DENTAL NEXT CLEANING 2026-09-22' },
  { id: 'f04', date: '2026-04-09', title: 'Spring Bike Tuneup', mood: 'excited', place: 'Valencia Cyclery', body: 'Replaced brake pads and oiled the bicycle chain before sunset.' },
  { id: 'f05', date: '2026-04-18', title: 'Pottery Workshop', mood: 'happy', place: 'Clay Studio', body: 'Thrown two stoneware ceramic mugs on the spinning wheel.' },
  { id: 'f06', date: '2026-05-03', title: 'Mom Birthday Dinner', mood: 'loved', place: 'Saffron Bistro', body: 'Celebrated Mom with pistachio cake and handwritten cards.' },
  { id: 'f07', date: '2026-05-19', title: 'Airport Run', mood: 'anxious', place: 'Terminal 2', body: 'Early morning shuttle to catch the Seattle flight.', ocr: 'BOARDING PASS SEAT 14C GATE B9 SEATTLE' },
  { id: 'f08', date: '2026-06-07', title: 'Ferry Across Sound', mood: 'calm', place: 'Bainbridge Ferry', body: 'Watched seagulls glide over misty water from the upper deck.' },
  { id: 'f09', date: '2026-06-21', title: 'Solstice Bonfire', mood: 'grateful', place: 'Ocean Beach', body: 'Toasted marshmallows and sang acoustic songs around driftwood.' },
  { id: 'f10', date: '2026-07-11', title: 'Bookstore Haul', mood: 'happy', place: 'City Lights', body: 'Bought three astronomy paperbacks and a brass fountain pen.', ocr: 'CITY LIGHTS RECEIPT FOUNTAIN PEN $28.50' },
  { id: 'f11', date: '2026-07-29', title: 'Dog Park Morning', mood: 'happy', place: 'Duboce Park', body: 'Milo chased tennis balls with two golden retrievers.' },
  { id: 'f12', date: '2026-08-15', title: 'Meteor Shower', mood: 'excited', place: 'Mount Tamalpais', body: 'Counted twenty Perseid shooting stars from our sleeping bags.' },
  { id: 'f13', date: '2026-08-26', title: 'Hardware Store', mood: 'calm', place: 'Ace Hardware', body: 'Picked up cedar wood stain and brass hinges for the bookshelf.' },
  { id: 'f14', date: '2026-09-08', title: 'Violin Recital', mood: 'loved', place: 'Conservatory Hall', body: 'Nora played a Vivaldi concerto with clear tone and steady bow.' },
  { id: 'f15', date: '2026-09-19', title: 'Rainy Ramen Night', mood: 'calm', place: 'Marufuku Ramen', body: 'Steaming tonkotsu broth while thunder rolled outside.', ocr: 'MARUFUKU RAMEN TONKOTSU $18.00' },
  { id: 'f16', date: '2026-10-02', title: 'Pumpkin Patch', mood: 'happy', place: 'Half Moon Bay', body: 'Selected two heirloom pumpkins and drank hot apple cider.' },
  { id: 'f17', date: '2026-10-15', title: 'Tax Extension Filed', mood: 'grateful', place: 'Home Desk', body: 'Submitted final quarterly paperwork and closed the laptop early.' },
  { id: 'f18', date: '2026-10-28', title: 'Marathon Training', mood: 'tired', place: 'Crissy Field', body: 'Completed eighteen kilometers along the bay despite headwinds.' },
  { id: 'f19', date: '2026-11-05', title: 'Pharmacy Pickup', mood: 'calm', place: 'Corner Pharmacy', body: 'Grabbed vitamin D supplements and bandages.', ocr: 'RX PICKUP VITAMIN D3 2000IU' },
  { id: 'f20', date: '2026-11-14', title: 'Jazz Trio Live', mood: 'excited', place: 'Black Cat Club', body: 'Upright bass solo brought the whole basement room to applause.' },
  { id: 'f21', date: '2026-11-26', title: 'Thanksgiving Pie', mood: 'grateful', place: 'Aunt Clara House', body: 'Baked pecan tart with dark chocolate crust for ten guests.' },
  { id: 'f22', date: '2026-11-30', title: 'Car Service', mood: 'tired', place: 'Bay Auto Shop', body: 'Oil change and tire rotation completed before noon.', ocr: 'INVOICE TIRE ROTATION OIL CHANGE $95.00' },
  { id: 'f23', date: '2026-12-02', title: 'Library Study', mood: 'calm', place: 'Main Library', body: 'Outlined the winter architecture essay on the quiet third floor.' },
  { id: 'f24', date: '2026-12-04', title: 'Latte Art Practice', mood: 'happy', place: 'Sightglass Coffee', body: 'Poured a clean rosetta with steamed oat milk.', ocr: 'SIGHTGLASS COFFEE OAT LATTE $5.75' },
  { id: 'f25', date: '2026-12-06', title: 'Winter Coat Tailoring', mood: 'happy', place: 'Market Tailor', body: 'Hemmed wool coat sleeves; ready for cold December mornings.' },
  { id: 'f26', date: '2026-12-07', title: 'Acoustic Vinyl Evening', mood: 'calm', place: 'Living Room', body: 'Spinning Chet Baker records while wrapping holiday gifts.' },
  { id: 'f27', date: '2026-12-08', title: 'Snow Globe Craft', mood: 'excited', place: 'Studio Table', body: 'Glued miniature pine trees inside glass jars for friends.' },
  { id: 'f28', date: '2025-03-11', title: 'Old March Hike', mood: 'happy', place: 'Muir Woods', body: 'Redwood canopy dripped morning fog along the creek bridge.' },
  { id: 'f29', date: '2025-07-04', title: 'Lake Tahoe Fireworks', mood: 'excited', place: 'Zephyr Cove', body: 'Watched reflections shimmer across alpine lake water.' },
  { id: 'f30', date: '2025-12-01', title: 'Piano Tuning', mood: 'calm', place: 'Parlor', body: 'Technician adjusted the upright piano hammers and middle octave.' },
];

interface FixtureQuestion {
  id: number;
  question: string;
  expectedMemoryId: string | null; // null => expect no evidence
}

const FIXTURE_QUESTIONS: FixtureQuestion[] = [
  { id: 1, question: 'When did I drink roasted hojicha tea?', expectedMemoryId: 'f01' },
  { id: 2, question: 'What did I bake in March?', expectedMemoryId: 'f02' },
  { id: 3, question: 'Where was my dentist cleaning receipt from?', expectedMemoryId: 'f03' },
  { id: 4, question: 'When did I replace my bicycle brake pads?', expectedMemoryId: 'f04' },
  { id: 5, question: 'What did I make at the Clay Studio?', expectedMemoryId: 'f05' },
  { id: 6, question: 'Where did we go for Mom birthday dinner?', expectedMemoryId: 'f06' },
  { id: 7, question: 'What seat number was on my Seattle boarding pass?', expectedMemoryId: 'f07' },
  { id: 8, question: 'When did I ride the Bainbridge Ferry?', expectedMemoryId: 'f08' },
  { id: 9, question: 'What happened at Ocean Beach on solstice?', expectedMemoryId: 'f09' },
  { id: 10, question: 'How much was the brass fountain pen receipt?', expectedMemoryId: 'f10' },
  { id: 11, question: 'Where did Milo chase tennis balls?', expectedMemoryId: 'f11' },
  { id: 12, question: 'When did I watch the Perseid meteor shower?', expectedMemoryId: 'f12' },
  { id: 13, question: 'Where did I buy cedar wood stain and brass hinges?', expectedMemoryId: 'f13' },
  { id: 14, question: 'What concerto did Nora play at Conservatory Hall?', expectedMemoryId: 'f14' },
  { id: 15, question: 'Which ramen shop did I visit during thunder?', expectedMemoryId: 'f15' },
  { id: 16, question: 'Where did I get heirloom pumpkins and apple cider?', expectedMemoryId: 'f16' },
  { id: 17, question: 'When did I submit quarterly tax paperwork?', expectedMemoryId: 'f17' },
  { id: 18, question: 'How far did I run at Crissy Field?', expectedMemoryId: 'f18' },
  { id: 19, question: 'What vitamin dosage was on my pharmacy receipt?', expectedMemoryId: 'f19' },
  { id: 20, question: 'Where did the jazz trio play an upright bass solo?', expectedMemoryId: 'f20' },
  { id: 21, question: 'What pie did I bake for Thanksgiving?', expectedMemoryId: 'f21' },
  { id: 22, question: 'When was my car tire rotation invoice?', expectedMemoryId: 'f22' },
  { id: 23, question: 'What essay did I outline at Main Library?', expectedMemoryId: 'f23' },
  { id: 24, question: 'What happened this week at Sightglass Coffee?', expectedMemoryId: 'f24' },
  { id: 25, question: 'Where did I get my wool coat sleeves hemmed?', expectedMemoryId: 'f25' },
  { id: 26, question: 'Which jazz records did I play while wrapping gifts?', expectedMemoryId: 'f26' },
  { id: 27, question: 'What craft did I glue inside glass jars today?', expectedMemoryId: 'f27' },
  { id: 28, question: 'What happened last March in botanical garden?', expectedMemoryId: 'f01' },
  { id: 29, question: 'When did we watch fireworks at Zephyr Cove?', expectedMemoryId: 'f29' },
  { id: 30, question: 'Did I go scuba diving with dolphins in Antarctica?', expectedMemoryId: null },
];

describe('Phase 1: 30-Question Grounded Q&A Fixture Suite & Hit@5 Evaluation', () => {
  const now = new Date('2026-12-08T12:00:00');
  let db: InMemoryDatabase;
  let summarizer: SummarizerEngine;

  beforeAll(async () => {
    db = new InMemoryDatabase();
    await runLocalMigrations(db);
    const repo = new LocalMemoryRepository(db);
    const statsSvc = new StatsService(repo);
    summarizer = new SummarizerEngine(db, statsSvc);
    useAiSettingsStore.setState({ smartFeaturesEnabled: true, selectedModelId: null, loaded: true });

    for (const f of FIXTURE_MEMORIES) {
      const ts = `${f.date}T19:00:00.000Z`;
      await repo.saveMemory({
        id: f.id,
        owner_id: 'fixture-user',
        date: f.date,
        title: f.title,
        mood: f.mood,
        place_name: f.place,
        is_highlight: false,
        sync_status: 'synced',
        created_at: ts,
        updated_at: ts,
      });
      await repo.saveItem({
        id: `${f.id}-text`,
        memory_id: f.id,
        item_type: 'text',
        text_content: f.body,
        media_path: null,
        latitude: null,
        longitude: null,
        place_name: null,
        order_index: 0,
        sync_status: 'synced',
        created_at: ts,
        updated_at: ts,
      });
      if (f.ocr) {
        await repo.saveItem({
          id: `${f.id}-photo`,
          memory_id: f.id,
          item_type: 'photo',
          text_content: `${f.title} scan`,
          media_path: `file:///fixture/${f.id}.jpg`,
          latitude: null,
          longitude: null,
          place_name: null,
          ocr_text: f.ocr,
          ocr_status: 'done',
          ocr_updated_at: ts,
          order_index: 1,
          sync_status: 'synced',
          created_at: ts,
          updated_at: ts,
        });
      }
    }
  });

  afterAll(async () => {
    await db.closeAsync();
  });

  it('achieves >= 90% Hit@5 across 30 fixture questions and enforces grounding label', async () => {
    let hits = 0;
    const misses: number[] = [];

    for (const fq of FIXTURE_QUESTIONS) {
      const res = await summarizer.answerDiaryQuestion(fq.question, { now });
      expect(res.answer).toContain(QA_DRAFT_LABEL);

      if (fq.expectedMemoryId === null) {
        if (res.sources.length === 0 && /no matching entries/i.test(res.answer)) {
          hits++;
        } else {
          misses.push(fq.id);
        }
      } else {
        const topIds = res.sources.map((s) => s.memoryId);
        if (topIds.includes(fq.expectedMemoryId)) {
          hits++;
        } else {
          misses.push(fq.id);
        }
      }
    }

    const hitRate = hits / FIXTURE_QUESTIONS.length;
    console.log(
      `[QA_FIXTURE_REPORT] Hit@5=${hits}/${FIXTURE_QUESTIONS.length} (${Math.round(hitRate * 100)}%) misses=${JSON.stringify(misses)}`,
    );
    expect(hitRate).toBeGreaterThanOrEqual(0.9);
  });
});
