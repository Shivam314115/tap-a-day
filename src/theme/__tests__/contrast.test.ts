import { evaluateMoodContrast } from '../../../scripts/checkContrast';

describe('Mood Contrast Verification (T1.6)', () => {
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
});
