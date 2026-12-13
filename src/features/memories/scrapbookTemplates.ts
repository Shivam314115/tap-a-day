import { format, parseISO } from 'date-fns';

export type ScrapbookTemplateId =
  | 'magazine_cover'
  | 'vinyl_tracks'
  | 'daily_pixel'
  | 'striped_letter'
  | 'collage_editorial';

export type ScrapbookPaletteKey =
  | 'editorial_dark'
  | 'vinyl_pop'
  | 'retro_pixel'
  | 'coastal_stripe'
  | 'collage_warm';

export interface ScrapbookPhotoInput {
  id: string;
  caption?: string | null;
}

export interface ScrapbookPhotoPlacement {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotationDeg: number;
  zIndex: number;
  autoCaption: string;
}

export interface ScrapbookNotePlacement {
  text: string;
  x: number;
  y: number;
  rotationDeg: number;
}

export interface ScrapbookSpreadPlan {
  templateId: ScrapbookTemplateId;
  templateName: string;
  paletteKey: ScrapbookPaletteKey;
  headline: string;
  subtitle: string;
  editionLabel: string;
  photoPlacements: ScrapbookPhotoPlacement[];
  notePlacements: ScrapbookNotePlacement[];
}

const TEMPLATE_ORDER: {
  id: ScrapbookTemplateId;
  name: string;
  paletteKey: ScrapbookPaletteKey;
}[] = [
  { id: 'magazine_cover', name: 'Birthday / Editorial Magazine', paletteKey: 'editorial_dark' },
  { id: 'vinyl_tracks', name: 'Favorite Songs & Vinyl', paletteKey: 'vinyl_pop' },
  { id: 'daily_pixel', name: 'The Daily Pixel', paletteKey: 'retro_pixel' },
  { id: 'striped_letter', name: 'Typewriter Letter Spread', paletteKey: 'coastal_stripe' },
  { id: 'collage_editorial', name: 'Layered Photo Collage', paletteKey: 'collage_warm' },
];

function formatEdition(dateStr: string): string {
  try {
    return `${format(parseISO(dateStr), 'MMMM yyyy').toUpperCase()} EDITION`;
  } catch {
    return 'SPECIAL EDITION';
  }
}

function buildAutoHeadline(
  templateId: ScrapbookTemplateId,
  title?: string | null,
  mood?: string | null,
): string {
  const cleanTitle = title?.trim();
  if (cleanTitle) {
    return cleanTitle.toUpperCase();
  }
  switch (templateId) {
    case 'magazine_cover':
      return 'DAILY MAGAZINE';
    case 'vinyl_tracks':
      return 'MY CURRENT TOP MOMENTS';
    case 'daily_pixel':
      return 'THE DAILY PIXEL';
    case 'striped_letter':
      return 'A LETTER FROM TODAY';
    case 'collage_editorial':
      return mood ? `${mood.toUpperCase()} CHAPTER` : 'TODAY IN FRAMES';
  }
}

function buildPhotoCaption(
  photo: ScrapbookPhotoInput,
  index: number,
  templateId: ScrapbookTemplateId,
): string {
  if (photo.caption?.trim()) return photo.caption.trim();
  if (templateId === 'vinyl_tracks') {
    return `0${index + 1} · Soundtrack moment`;
  }
  if (templateId === 'daily_pixel') {
    return `pixel_${index + 1}.png`;
  }
  if (templateId === 'magazine_cover') {
    return index === 0 ? 'Cover story' : `Feature 0${index + 1}`;
  }
  return `Frame #${index + 1}`;
}

/**
 * Generates a unique scrapbook template + auto-arranged photo & note coordinates
 * every time it is called, inspired by editorial magazine, vinyl, pixel, and
 * typewriter letter spreads.
 */
export function generateUniqueScrapbookLayout(input: {
  date: string;
  title?: string | null;
  noteText?: string | null;
  mood?: string | null;
  photos: ScrapbookPhotoInput[];
  previousTemplateId?: ScrapbookTemplateId | null;
  seed?: number;
  minStartY?: number;
}): ScrapbookSpreadPlan {
  const seed = input.seed ?? Date.now();
  const candidates = input.previousTemplateId
    ? TEMPLATE_ORDER.filter((t) => t.id !== input.previousTemplateId)
    : TEMPLATE_ORDER;
  const chosen = candidates[Math.abs(seed) % candidates.length];

  const startY = Math.max(280, input.minStartY ?? 360);
  const rightColX = 430;
  const editionLabel = formatEdition(input.date);
  const headline = buildAutoHeadline(chosen.id, input.title, input.mood);
  const subtitle =
    input.noteText?.trim().split(/[.!?\n]/)[0].trim().slice(0, 56) ||
    (input.mood ? `Feeling ${input.mood} · captured locally` : 'Curated from your day');

  const photoPlacements: ScrapbookPhotoPlacement[] = [];
  const notePlacements: ScrapbookNotePlacement[] = [];

  input.photos.forEach((photo, idx) => {
    const autoCaption = buildPhotoCaption(photo, idx, chosen.id);
    if (chosen.id === 'magazine_cover') {
      // Hero cover photo + staggered editorial side column
      if (idx === 0) {
        photoPlacements.push({
          id: photo.id,
          x: rightColX,
          y: 48,
          width: 240,
          height: 290,
          rotationDeg: 0,
          zIndex: 4,
          autoCaption,
        });
      } else {
        const col = (idx - 1) % 2;
        const row = Math.floor((idx - 1) / 2);
        photoPlacements.push({
          id: photo.id,
          x: rightColX + col * 195,
          y: 365 + row * 205,
          width: 175,
          height: 185,
          rotationDeg: col === 0 ? -2 : 2,
          zIndex: 3 + idx,
          autoCaption,
        });
      }
    } else if (chosen.id === 'vinyl_tracks') {
      // Arc / staggered vinyl album-art arrangement
      const arcOffsets = [
        { dx: 18, dy: 0, rot: -6 },
        { dx: 205, dy: 42, rot: 4 },
        { dx: 48, dy: 195, rot: 3 },
        { dx: 230, dy: 235, rot: -4 },
      ];
      const slot = arcOffsets[idx % arcOffsets.length];
      const cycle = Math.floor(idx / arcOffsets.length);
      photoPlacements.push({
        id: photo.id,
        x: rightColX + slot.dx,
        y: 64 + slot.dy + cycle * 410,
        width: 162,
        height: 168,
        rotationDeg: slot.rot,
        zIndex: 5 + idx,
        autoCaption,
      });
    } else if (chosen.id === 'daily_pixel') {
      // Crisp 2-column retro Paint grid
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      photoPlacements.push({
        id: photo.id,
        x: rightColX + col * 192,
        y: 60 + row * 196,
        width: 174,
        height: 178,
        rotationDeg: 0,
        zIndex: 4 + idx,
        autoCaption,
      });
    } else if (chosen.id === 'striped_letter') {
      // Twin angled locket-style frames + lower gallery
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      photoPlacements.push({
        id: photo.id,
        x: rightColX + col * 205,
        y: 80 + row * 215,
        width: 178,
        height: 192,
        rotationDeg: col === 0 ? -4 : 4,
        zIndex: 5 + idx,
        autoCaption,
      });
    } else {
      // Layered Collage Editorial
      const jitterX = ((idx * 37 + Math.abs(seed)) % 36) - 18;
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      photoPlacements.push({
        id: photo.id,
        x: rightColX + col * 190 + jitterX,
        y: 52 + row * 200,
        width: 180,
        height: 190,
        rotationDeg: col === 0 ? -5 : 5,
        zIndex: 4 + idx,
        autoCaption,
      });
    }
  });

  // Add a curated callout note matching the template style
  const noteY = Math.max(startY, 440);
  if (chosen.id === 'magazine_cover') {
    notePlacements.push({
      text: `${editionLabel}\nGET TO KNOW TODAY: ${subtitle}`,
      x: 56,
      y: noteY,
      rotationDeg: -1,
    });
  } else if (chosen.id === 'vinyl_tracks') {
    notePlacements.push({
      text: `01 · ${subtitle}\n02 · ${input.mood ? `Mood: ${input.mood}` : 'Unfiltered day'}`,
      x: 56,
      y: noteY,
      rotationDeg: 1,
    });
  } else if (chosen.id === 'daily_pixel') {
    notePlacements.push({
      text: `THE DAILY PIXEL // ${input.date}\n"${subtitle}"`,
      x: 56,
      y: noteY,
      rotationDeg: 0,
    });
  } else if (chosen.id === 'striped_letter') {
    notePlacements.push({
      text: `Dear Future Me,\n${subtitle}`,
      x: 56,
      y: noteY,
      rotationDeg: -2,
    });
  } else {
    notePlacements.push({
      text: `ISSUE · ${input.date}\n${subtitle}`,
      x: 56,
      y: noteY,
      rotationDeg: 2,
    });
  }

  return {
    templateId: chosen.id,
    templateName: chosen.name,
    paletteKey: chosen.paletteKey,
    headline,
    subtitle,
    editionLabel,
    photoPlacements,
    notePlacements,
  };
}
