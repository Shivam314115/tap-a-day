import React from 'react';
import { render } from '@testing-library/react-native';
import IndexScreen from '../index';

describe('IndexScreen', () => {
  it('renders the title and tagline', async () => {
    const { getByText } = await render(<IndexScreen />);
    expect(getByText('Tap a Day')).toBeTruthy();
    expect(getByText('Tap a day. Relive it.')).toBeTruthy();
  });
});

