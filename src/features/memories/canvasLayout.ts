import { NOTEBOOK_LINE_HEIGHT } from '@/src/theme';

export type CanvasItemKind = 'photo' | 'video' | 'voice' | 'note';

export interface CanvasPositionedItem {
  id: string;
  kind: CanvasItemKind;
  x: number;
  y: number;
}

const ITEM_SIZE: Record<CanvasItemKind, { width: number; height: number }> = {
  photo: { width: 156, height: 158 },
  video: { width: 156, height: 158 },
  voice: { width: 196, height: 96 },
  note: { width: 176, height: 110 },
};

const CANVAS_WIDTH = 960;
const ITEM_GAP = 12;
const TIDY_COLUMNS = [360, 580] as const;

function snapToNotebookLine(value: number): number {
  return Math.round(value / NOTEBOOK_LINE_HEIGHT) * NOTEBOOK_LINE_HEIGHT;
}

function snapMinimumToNotebookLine(value: number): number {
  return Math.ceil(value / NOTEBOOK_LINE_HEIGHT) * NOTEBOOK_LINE_HEIGHT;
}

function overlaps(
  a: CanvasPositionedItem,
  b: CanvasPositionedItem,
): boolean {
  const aSize = ITEM_SIZE[a.kind];
  const bSize = ITEM_SIZE[b.kind];
  return (
    a.x < b.x + bSize.width + ITEM_GAP &&
    a.x + aSize.width + ITEM_GAP > b.x &&
    a.y < b.y + bSize.height + ITEM_GAP &&
    a.y + aSize.height + ITEM_GAP > b.y
  );
}

/**
 * Keeps scrapbook items below the writing/checklist column, inside the paper,
 * and clear of one another. Their horizontal placement remains user controlled.
 */
export function layoutCanvasItems<T extends CanvasPositionedItem>(
  items: T[],
  minimumY: number,
): T[] {
  const placed: T[] = [];

  for (const item of items) {
    const size = ITEM_SIZE[item.kind];
    const next: T = {
      ...item,
      x: Math.max(0, Math.min(CANVAS_WIDTH - size.width, Math.round(item.x))),
      y: Math.max(
        item.kind === 'note' ? 0 : snapMinimumToNotebookLine(minimumY),
        snapToNotebookLine(item.y),
      ),
    };

    while (placed.some((previous) => overlaps(next, previous))) {
      next.y += NOTEBOOK_LINE_HEIGHT;
    }

    placed.push(next);
  }

  return placed;
}

/**
 * Places scrapbook items into two calm columns to the right of the writing
 * area. The caller owns undo state and persists after an explicit save.
 */
export function tidyCanvasItems<T extends CanvasPositionedItem>(
  items: T[],
  minimumY: number,
): T[] {
  const columnY = [snapMinimumToNotebookLine(minimumY), snapMinimumToNotebookLine(minimumY)];
  const orderedItems = [...items].sort((a, b) => a.y - b.y || a.x - b.x);

  return orderedItems.map((item) => {
    const size = ITEM_SIZE[item.kind];
    const columnIndex = columnY[0] <= columnY[1] ? 0 : 1;
    const x = Math.min(CANVAS_WIDTH - size.width, TIDY_COLUMNS[columnIndex]);
    const y = columnY[columnIndex];
    columnY[columnIndex] = snapMinimumToNotebookLine(y + size.height + ITEM_GAP);
    return { ...item, x, y };
  });
}
