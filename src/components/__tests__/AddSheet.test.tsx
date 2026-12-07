import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { AddSheet } from '../AddSheet';

describe('AddSheet Component (T4.4)', () => {
  it('renders all active capture tiles including video', async () => {
    const handleClose = jest.fn();
    const handleSelect = jest.fn();

    const { getByText } = await render(
      <AddSheet
        visible={true}
        onClose={handleClose}
        onSelectOption={handleSelect}
      />,
    );

    expect(getByText('Capture a Memory')).toBeTruthy();
    expect(getByText('Write')).toBeTruthy();
    expect(getByText('Photo')).toBeTruthy();
    expect(getByText('Video')).toBeTruthy();
    expect(getByText('Voice note')).toBeTruthy();
    expect(getByText('Place')).toBeTruthy();

    // Select Write option
    fireEvent.press(getByText('Write'));
    expect(handleClose).toHaveBeenCalled();
    expect(handleSelect).toHaveBeenCalledWith('write');
  });

  it('calls select option for photo, video, voice, and place', async () => {
    const handleClose = jest.fn();
    const handleSelect = jest.fn();

    const { getByText } = await render(
      <AddSheet
        visible={true}
        onClose={handleClose}
        onSelectOption={handleSelect}
      />,
    );

    fireEvent.press(getByText('Photo'));
    expect(handleSelect).toHaveBeenCalledWith('photo');

    fireEvent.press(getByText('Video'));
    expect(handleSelect).toHaveBeenCalledWith('video');

    fireEvent.press(getByText('Voice note'));
    expect(handleSelect).toHaveBeenCalledWith('voice');

    fireEvent.press(getByText('Place'));
    expect(handleSelect).toHaveBeenCalledWith('place');
  });
});
