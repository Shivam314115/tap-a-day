import { z } from 'zod';

export const AestheticPackManifestSchema = z.object({
  id: z
    .string()
    .min(2)
    .max(48)
    .regex(/^[a-z0-9_-]+$/),
  name: z.string().min(2).max(40),
  description: z.string().min(4).max(160),
  version: z.number().int().min(1).max(99),
  paperVariant: z.enum(['ruled', 'plain', 'dot']),
  paperColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  surfaceColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  inkColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  fontId: z.enum(['indie_flower', 'shadows_into_light', 'dawning_of_a_new_day']),
  stickers: z.array(z.string().min(1).max(24)).max(12),
});

export type AestheticPackManifest = z.infer<typeof AestheticPackManifestSchema>;

export const BUILT_IN_AESTHETIC_PACKS: AestheticPackManifest[] = [
  {
    id: 'dark_academia',
    name: 'Dark Academia',
    description: 'Warm parchment paper, espresso ink, and antique brass highlights.',
    version: 1,
    paperVariant: 'ruled',
    paperColor: '#2B241E',
    surfaceColor: '#362D26',
    inkColor: '#EAE0D2',
    accentColor: '#C59B5F',
    fontId: 'dawning_of_a_new_day',
    stickers: ['wax-seal', 'fountain-pen', 'library-card', 'pressed-oak'],
  },
  {
    id: 'y2k',
    name: 'Y2K Gel Pen',
    description: 'Crisp lilac grid notes with electric bubblegum and cyber-silver pops.',
    version: 1,
    paperVariant: 'dot',
    paperColor: '#F3EEFF',
    surfaceColor: '#FFFFFF',
    inkColor: '#1E1638',
    accentColor: '#D92B8A',
    fontId: 'shadows_into_light',
    stickers: ['chrome-star', 'flip-phone', 'butterfly', 'pixel-heart'],
  },
  {
    id: 'coquette',
    name: 'Coquette Ribbon',
    description: 'Blush cream stationery, mulberry ink, and soft satin accents.',
    version: 1,
    paperVariant: 'ruled',
    paperColor: '#FDF4F5',
    surfaceColor: '#FFF9FA',
    inkColor: '#3B232B',
    accentColor: '#C84B78',
    fontId: 'indie_flower',
    stickers: ['satin-bow', 'pearl-clip', 'teacup', 'lace-stamp'],
  },
  {
    id: 'minimal_mono',
    name: 'Minimal Mono',
    description: 'High-contrast alabaster card stock, pure graphite ink, and zero distractions.',
    version: 1,
    paperVariant: 'plain',
    paperColor: '#F6F6F4',
    surfaceColor: '#FFFFFF',
    inkColor: '#141414',
    accentColor: '#3D3D3D',
    fontId: 'shadows_into_light',
    stickers: ['grid-stamp', 'dot-marker', 'mono-index', 'bracket'],
  },
];

export function validateAestheticPackManifest(raw: unknown): {
  valid: boolean;
  pack?: AestheticPackManifest;
  error?: string;
} {
  const parsed = AestheticPackManifestSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
    };
  }
  return { valid: true, pack: parsed.data };
}

export function getBuiltInPackById(id: string | null | undefined): AestheticPackManifest | null {
  if (!id) return null;
  return BUILT_IN_AESTHETIC_PACKS.find((p) => p.id === id) ?? null;
}
