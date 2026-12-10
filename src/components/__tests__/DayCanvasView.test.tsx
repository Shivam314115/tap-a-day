import React from 'react';
import { render } from '@testing-library/react-native';
import { ThemeProvider } from '@/src/theme';
import { DayCanvasView, resolveDayCanvasElements } from '../DayCanvasView';
import { LocalMemory, LocalMemoryItem } from '@/src/features/memories/localMemoryRepository';

const baseMemory: LocalMemory = {
  id: 'mem-canvas-1',
  owner_id: 'local-user',
  date: '2026-12-07',
  title: 'Canvas Memory',
  mood: 'calm',
  is_highlight: false,
  sync_status: 'synced',
  created_at: '2026-12-07T10:00:00Z',
  updated_at: '2026-12-07T10:00:00Z',
};

describe('DayCanvasView (Phase 2.2)', () => {
  it('preserves saved positions, sizes, z-order, floating notes, and drawings', () => {
    const items: LocalMemoryItem[] = [
      {
        id: 'photo-top',
        memory_id: 'mem-canvas-1',
        item_type: 'photo',
        text_content: 'Sunset polaroid',
        media_path: 'file:///sunset.jpg',
        latitude: null,
        longitude: null,
        place_name: null,
        pos_x: 120,
        pos_y: 440,
        item_meta: JSON.stringify({ width: 220, height: 240, rotationDeg: 3, zIndex: 5 }),
        order_index: 0,
        sync_status: 'synced',
        created_at: '2026-12-07T10:00:00Z',
        updated_at: '2026-12-07T10:00:00Z',
      },
      {
        id: 'note-back',
        memory_id: 'mem-canvas-1',
        item_type: 'text',
        text_content: 'Floating reminder',
        media_path: null,
        latitude: null,
        longitude: null,
        place_name: null,
        pos_x: 60,
        pos_y: 410,
        item_meta: JSON.stringify({ kind: 'floating_note', zIndex: 1 }),
        order_index: 1,
        sync_status: 'synced',
        created_at: '2026-12-07T10:00:00Z',
        updated_at: '2026-12-07T10:00:00Z',
      },
      {
        id: 'draw-1',
        memory_id: 'mem-canvas-1',
        item_type: 'photo',
        text_content: null,
        media_path: null,
        latitude: null,
        longitude: null,
        place_name: null,
        pos_x: 40,
        pos_y: 430,
        item_meta: JSON.stringify({
          kind: 'drawing',
          width: 300,
          height: 200,
          zIndex: 3,
          strokes: [{ d: 'M10 10 L80 40', color: 'black', strokeWidth: 3 }],
        }),
        order_index: 2,
        sync_status: 'synced',
        created_at: '2026-12-07T10:00:00Z',
        updated_at: '2026-12-07T10:00:00Z',
      },
    ];

    const resolved = resolveDayCanvasElements(items);
    expect(resolved.elements.map((e) => e.item.id)).toEqual([
      'note-back',
      'draw-1',
      'photo-top',
    ]);
    expect(resolved.elements[2].width).toBe(220);
    expect(resolved.elements[2].height).toBe(240);
    expect(resolved.elements[2].x).toBe(120);
    expect(resolved.elements[1].kind).toBe('drawing');
  });

  it('automatically lays out older items lacking coordinates using Tidy Page rules', () => {
    const legacyItems: LocalMemoryItem[] = [
      {
        id: 'legacy-photo-1',
        memory_id: 'mem-canvas-1',
        item_type: 'photo',
        text_content: 'Coffee cup',
        media_path: 'file:///coffee.jpg',
        latitude: null,
        longitude: null,
        place_name: null,
        pos_x: null,
        pos_y: null,
        order_index: 0,
        sync_status: 'synced',
        created_at: '2026-12-07T10:00:00Z',
        updated_at: '2026-12-07T10:00:00Z',
      },
      {
        id: 'legacy-voice-1',
        memory_id: 'mem-canvas-1',
        item_type: 'voice',
        text_content: 'Evening thought',
        media_path: 'file:///voice.m4a',
        latitude: null,
        longitude: null,
        place_name: null,
        duration_sec: 12,
        pos_x: null,
        pos_y: null,
        order_index: 1,
        sync_status: 'synced',
        created_at: '2026-12-07T10:00:00Z',
        updated_at: '2026-12-07T10:00:00Z',
      },
    ];

    const resolved = resolveDayCanvasElements(legacyItems);
    expect(resolved.elements).toHaveLength(2);
    expect(resolved.elements[0].x).toBeGreaterThanOrEqual(0);
    expect(resolved.elements[0].y).toBeGreaterThanOrEqual(420);
    expect(resolved.elements[1].y).toBeGreaterThanOrEqual(420);
  });

  it('renders read-only DayCanvasView without crashing', async () => {
    const items: LocalMemoryItem[] = [
      {
        id: 'main-note',
        memory_id: 'mem-canvas-1',
        item_type: 'text',
        text_content: 'Afternoon walk by the river.',
        media_path: null,
        latitude: null,
        longitude: null,
        place_name: null,
        order_index: 0,
        sync_status: 'synced',
        created_at: '2026-12-07T10:00:00Z',
        updated_at: '2026-12-07T10:00:00Z',
      },
    ];

    const { getByText } = await render(
      <ThemeProvider>
        <DayCanvasView
          memory={baseMemory}
          items={items}
          tasks={[]}
          tags={['river']}
          uploads={[]}
          signedUrls={{}}
          onPressPhoto={jest.fn()}
        />
      </ThemeProvider>,
    );

    expect(getByText('Canvas Memory')).toBeTruthy();
    expect(getByText('Afternoon walk by the river.')).toBeTruthy();
    expect(getByText('#river')).toBeTruthy();
  });
});
