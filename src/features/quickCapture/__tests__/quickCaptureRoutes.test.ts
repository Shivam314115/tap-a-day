import { getQuickCaptureRoute } from '../quickCaptureRoutes';

describe('getQuickCaptureRoute', () => {
  it.each([
    ['note', '/write'],
    ['photo', '/photos'],
    ['voice', '/voice'],
    ['mood', '/(tabs)/home'],
  ])('routes %s capture to its existing local flow', (mode, route) => {
    expect(getQuickCaptureRoute(mode)).toBe(route);
  });

  it('falls back to note capture for unknown modes', () => {
    expect(getQuickCaptureRoute('unknown')).toBe('/write');
    expect(getQuickCaptureRoute(null)).toBe('/write');
  });
});
