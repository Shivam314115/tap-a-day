import React from 'react';
import { render } from '@testing-library/react-native';
import DesignGalleryScreen from '../(dev)/gallery';
import { ThemeProvider } from '@/src/theme';

describe('Design Gallery Route (T1.4)', () => {
  it('renders all token groups and components in light mode', async () => {
    const { getByText } = await render(
      <ThemeProvider initialMode="light">
        <DesignGalleryScreen />
      </ThemeProvider>,
    );
    expect(getByText('Design System Gallery')).toBeTruthy();
    expect(getByText('Mood Palette (8 Moods)')).toBeTruthy();
    expect(getByText('Calendar Day Cell States')).toBeTruthy();
    expect(getByText('Memory Card')).toBeTruthy();
  });

  it('renders in dark mode', async () => {
    const { getByText } = await render(
      <ThemeProvider initialMode="dark">
        <DesignGalleryScreen />
      </ThemeProvider>,
    );
    expect(getByText('Design System Gallery')).toBeTruthy();
  });
});
