import { generateUniqueScrapbookLayout } from '../scrapbookTemplates';

describe('scrapbookTemplates AI layout generator', () => {
  it('generates a distinct template when given previousTemplateId', () => {
    const first = generateUniqueScrapbookLayout({
      date: '2026-12-13',
      title: 'Birthday Evening',
      mood: 'happy',
      photos: [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }],
      seed: 0,
    });

    const second = generateUniqueScrapbookLayout({
      date: '2026-12-13',
      title: 'Birthday Evening',
      mood: 'happy',
      photos: [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }],
      previousTemplateId: first.templateId,
      seed: 0,
    });

    expect(second.templateId).not.toBe(first.templateId);
    expect(first.photoPlacements).toHaveLength(3);
    expect(second.photoPlacements).toHaveLength(3);
    expect(first.notePlacements.length).toBeGreaterThan(0);
  });

  it('auto-generates captions for photos without manual captions', () => {
    const plan = generateUniqueScrapbookLayout({
      date: '2026-12-13',
      photos: [{ id: 'p1', caption: null }, { id: 'p2', caption: 'Custom note' }],
      seed: 1,
    });

    expect(plan.photoPlacements[0].autoCaption.length).toBeGreaterThan(0);
    expect(plan.photoPlacements[1].autoCaption).toBe('Custom note');
  });
});
