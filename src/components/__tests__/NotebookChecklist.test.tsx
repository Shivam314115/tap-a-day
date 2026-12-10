import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { NotebookChecklist } from '../NotebookChecklist';
import { ThemeProvider } from '@/src/theme';

describe('NotebookChecklist', () => {
  it('clears the selected habit after adding a task and exposes selection state', async () => {
    const onAddTask = jest.fn();
    const { getByLabelText, getByPlaceholderText } = await render(
      <ThemeProvider initialMode="light">
        <NotebookChecklist
          tasks={[]}
          onToggleTask={jest.fn()}
          onAddTask={onAddTask}
        />
      </ThemeProvider>,
    );

    const readTag = getByLabelText('Tag habit Read');
    fireEvent.press(readTag);
    await waitFor(() => {
      expect(getByLabelText('Tag habit Read').props.accessibilityState.selected).toBe(true);
    });
    const taskInput = getByPlaceholderText('Add to-do or daily habit...');
    fireEvent.changeText(taskInput, 'Read ten pages');
    await waitFor(() => {
      expect(taskInput.props.value).toBe('Read ten pages');
      expect(getByLabelText('Add task item').props.accessibilityState.disabled).toBe(false);
    });
    fireEvent.press(getByLabelText('Add task item'));

    await waitFor(() => {
      expect(onAddTask).toHaveBeenNthCalledWith(1, 'Read ten pages', 'read');
      expect(getByLabelText('Tag habit Read').props.accessibilityState.selected).toBe(false);
    });

    const nextTaskInput = getByPlaceholderText('Add to-do or daily habit...');
    fireEvent.changeText(nextTaskInput, 'Drink water');
    await waitFor(() => expect(nextTaskInput.props.value).toBe('Drink water'));
    fireEvent.press(getByLabelText('Add task item'));
    await waitFor(() => {
      expect(onAddTask).toHaveBeenNthCalledWith(2, 'Drink water', null);
    });
  });
});
