import {
  evaluateMoodContrast,
  evaluateThemeSurfaceContrast,
} from '../../../scripts/checkContrast';

describe('Mood & Surface Contrast Verification (WCAG AA)', () => {
  it('all 16 mood fill and foreground pairs meet or exceed WCAG AA contrast of 4.5:1', () => {
    const results = evaluateMoodContrast();
    const failures = results.filter((r) => !r.passes);

    if (failures.length > 0) {
      const summary = failures
        .map(
          (f) =>
            `  ${f.mood} (${f.mode}): fill ${f.fill} vs foreground ${f.foreground} has contrast ${f.contrast}:1 (required: 4.5:1)`,
        )
        .join('\n');
      throw new Error(`Mood contrast failures detected:\n${summary}`);
    }

    expect(failures).toHaveLength(0);
    expect(results).toHaveLength(16);
  });

  it('all Light and Dark paper surfaces meet WCAG AA 4.5:1 contrast for body, muted & ink colors', () => {
    const results = evaluateThemeSurfaceContrast();
    const failures = results.filter((r) => !r.passes);

    if (failures.length > 0) {
      const summary = failures
        .map(
          (f) =>
            `  ${f.mode} ${f.pair} (${f.foreground} on ${f.background}): ${f.contrast}:1 (required: 4.5:1)`,
        )
        .join('\n');
      throw new Error(`Surface contrast failures detected:\n${summary}`);
    }

    expect(failures).toHaveLength(0);
    expect(results.length).toBeGreaterThanOrEqual(48);
  });
});
