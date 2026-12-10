import React from 'react';
import { AccessibilityInfo, Text } from 'react-native';
import { render } from '@testing-library/react-native';
import { ThemeProvider, lightTheme, motion } from '@/src/theme';
import { haptics } from '@/src/platform/haptics';
import {
  AnimatedInkCircle,
  AnimatedNotebookEntrance,
  AnimatedPencilLoader,
  AnimatedSaveStamp,
  AnimatedDoodleCharacter,
} from '@/src/animation';

async function withTheme(ui: React.ReactElement) {
  return await render(<ThemeProvider>{ui}</ThemeProvider>);
}

describe('Motion Design System & Animation Primitives', () => {
  it('defines centralized paper & ink motion tokens', () => {
    expect(motion.duration.instant).toBe(100);
    expect(motion.duration.fast).toBe(150);
    expect(motion.duration.normal).toBe(220);
    expect(motion.duration.deliberate).toBe(300);
    expect(motion.duration.expressive).toBe(400);
    expect(motion.duration.pageTransition).toBeGreaterThanOrEqual(300);
    expect(motion.duration.pageTransition).toBeLessThanOrEqual(380);

    expect(motion.spring.paperPress.useNativeDriver).toBe(true);
    expect(motion.spring.paperSettle.useNativeDriver).toBe(true);
    expect(motion.spring.stickerPop.useNativeDriver).toBe(true);
    expect(motion.presets.paperPress.scaleTo).toBeLessThan(1);
    expect(motion.presets.inkStamp.fromScale).toBeLessThan(1);
  });

  it('haptics service no-ops cleanly in test environment without throwing', () => {
    expect(() => haptics.light()).not.toThrow();
    expect(() => haptics.selection()).not.toThrow();
    expect(() => haptics.success()).not.toThrow();
  });

  it('renders AnimatedNotebookEntrance and respects AccessibilityInfo reduced motion', async () => {
    const spy = jest
      .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockResolvedValue(true);

    const { getByText } = await withTheme(
      <AnimatedNotebookEntrance index={2}>
        <Text>Paper entry</Text>
      </AnimatedNotebookEntrance>,
    );

    expect(getByText('Paper entry')).toBeTruthy();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('renders ink circle, save stamp, pencil loader, and doodle character cleanly', async () => {
    const { getByText, getByLabelText, rerender } = await withTheme(
      <>
        <AnimatedInkCircle size={40} color={lightTheme.colors.primary} active />
        <AnimatedSaveStamp visible label="Saved locally" />
        <AnimatedPencilLoader label="Loading memories" />
        <AnimatedDoodleCharacter>
          <Text>Doodle</Text>
        </AnimatedDoodleCharacter>
      </>,
    );

    expect(getByText('Saved locally')).toBeTruthy();
    expect(getByText('Loading memories')).toBeTruthy();
    expect(getByLabelText('Loading memories')).toBeTruthy();
    expect(getByText('Doodle')).toBeTruthy();

    await rerender(
      <ThemeProvider>
        <AnimatedInkCircle size={40} color={lightTheme.colors.primary} active={false} />
        <AnimatedSaveStamp visible={false} label="Saved locally" />
      </ThemeProvider>,
    );
  });
});
