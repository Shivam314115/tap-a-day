export type QuickCaptureMode = 'note' | 'photo' | 'voice' | 'mood';

const QUICK_CAPTURE_ROUTES: Record<QuickCaptureMode, string> = {
  note: '/write',
  photo: '/photos',
  voice: '/voice',
  mood: '/(tabs)/home',
};

export function getQuickCaptureRoute(mode: string | null | undefined): string {
  if (mode === 'photo' || mode === 'voice' || mode === 'mood') {
    return QUICK_CAPTURE_ROUTES[mode];
  }
  return QUICK_CAPTURE_ROUTES.note;
}
