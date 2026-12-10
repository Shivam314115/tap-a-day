import { layoutCanvasItems, tidyCanvasItems } from '../canvasLayout';

describe('layoutCanvasItems', () => {
  it('keeps every item below the writing area and snaps positions to notebook lines', () => {
    const result = layoutCanvasItems(
      [
        { id: 'photo', kind: 'photo', x: 420, y: 12 },
        { id: 'voice', kind: 'voice', x: 430, y: 12 },
      ],
      400,
    );

    expect(result[0].y).toBeGreaterThanOrEqual(400);
    expect(result[0].y % 28).toBe(0);
    expect(result[1].y).toBeGreaterThan(result[0].y);
  });

  it('clamps items inside the paper and shifts collisions down without changing their order', () => {
    const result = layoutCanvasItems(
      [
        { id: 'first', kind: 'photo', x: 2000, y: 420 },
        { id: 'second', kind: 'note', x: 950, y: 420 },
      ],
      0,
    );

    expect(result[0].x).toBe(804);
    expect(result[0].y).toBe(420);
    expect(result[1].x).toBe(784);
    expect(result[1].y).toBeGreaterThan(result[0].y);
  });

  it('allows floating writing notes anywhere, including above the main body', () => {
    const [note] = layoutCanvasItems(
      [{ id: 'note', kind: 'note', x: 500, y: 224 }],
      700,
    );

    expect(note.y).toBe(224);
  });

  it('tidies items into predictable columns below the writing area', () => {
    const input = [
      { id: 'photo', kind: 'photo' as const, x: 40, y: 720 },
      { id: 'voice', kind: 'voice' as const, x: 450, y: 350 },
      { id: 'note', kind: 'note' as const, x: 300, y: 180 },
      { id: 'video', kind: 'video' as const, x: 720, y: 560 },
    ];

    const first = tidyCanvasItems(input, 400);
    const second = tidyCanvasItems(input, 400);

    expect(first).toEqual(second);
    expect(first.every((item) => item.y >= 420)).toBe(true);
    expect(first.map(({ x }) => x).sort()).toEqual([360, 360, 580, 580]);
    expect(first.find((item) => item.id === 'voice')?.y).toBe(420);
    expect(first.find((item) => item.id === 'note')?.y).toBe(420);
  });
});
