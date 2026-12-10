/**
 * Physical Notebook To-Do Checklist & Habit Tagger
 * Aligns hand-drawn square checkboxes onto 28dp horizontal lines and feeds
 * `local_tasks` / `local_habits` for streak tracking and future User API export.
 */

import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, useJournalFont, NOTEBOOK_LINE_HEIGHT } from '@/src/theme';
import { DEFAULT_HABIT_TAGS, LocalTask } from '@/src/features/tasks/taskRepository';
import { haptics } from '@/src/platform/haptics';

export interface NotebookChecklistProps {
  tasks: LocalTask[];
  editable?: boolean;
  onToggleTask: (taskId: string) => void;
  onAddTask?: (title: string, habitKey: string | null) => void;
  onDeleteTask?: (taskId: string) => void;
}

export function NotebookChecklist({
  tasks,
  editable = true,
  onToggleTask,
  onAddTask,
  onDeleteTask,
}: NotebookChecklistProps) {
  const theme = useTheme();
  const journalFont = useJournalFont();

  const [newTaskText, setNewTaskText] = useState('');
  const [selectedHabit, setSelectedHabit] = useState<string | null>(null);

  const handleSubmit = () => {
    const trimmed = newTaskText.trim();
    if (!trimmed || !onAddTask) return;
    haptics.selection();
    onAddTask(trimmed, selectedHabit);
    setNewTaskText('');
    setSelectedHabit(null);
  };

  if (!editable && tasks.length === 0) return null;

  return (
    <View
      style={[
        styles.container,
        { borderColor: theme.colors.notebook.notebookBlue },
      ]}
    >
      <View style={styles.headerRow}>
        <Text
          style={[
            styles.heading,
            { color: theme.colors.primary, fontFamily: theme.fonts.uiBold },
          ]}
        >
          Notebook Checklist & Habits
        </Text>
      </View>

      {tasks.map((task) => (
        <View
          key={task.id}
          style={[
            styles.taskRow,
            { borderBottomColor: theme.colors.notebook.notebookBlue },
          ]}
        >
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: task.is_completed }}
            accessibilityLabel={`${task.title}${task.is_completed ? ', completed' : ''}`}
            onPress={() => {
              haptics.selection();
              onToggleTask(task.id);
            }}
            style={styles.checkboxHitTarget}
          >
            <View
              style={[
                styles.squareBox,
                {
                  borderColor: task.is_completed
                    ? theme.colors.primary
                    : theme.colors.inkOutline,
                  backgroundColor: task.is_completed
                    ? theme.colors.primary
                    : 'transparent',
                  borderRadius: 3,
                },
              ]}
            >
              {task.is_completed && (
                <Ionicons name="checkmark" size={14} color={theme.colors.onPrimary} />
              )}
            </View>
          </Pressable>

          <Text
            style={[
              styles.taskTitle,
              {
                color: task.is_completed
                  ? theme.colors.onSurfaceMuted
                  : journalFont.inkColor,
                fontFamily: journalFont.fontFamily,
                fontSize: journalFont.fontSize - 1,
                lineHeight: NOTEBOOK_LINE_HEIGHT,
                textDecorationLine: task.is_completed ? 'line-through' : 'none',
                includeFontPadding: false,
              },
            ]}
          >
            {task.title}
          </Text>

          {task.habit_key ? (
            <View
              style={[
                styles.habitBadge,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.full,
                },
              ]}
            >
              <Text
                style={[
                  styles.habitBadgeText,
                  { color: theme.colors.notebook.violet, fontFamily: theme.fonts.uiSemiBold },
                ]}
              >
                #{task.habit_key}
              </Text>
            </View>
          ) : null}

          {editable && onDeleteTask && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Delete task ${task.title}`}
              accessibilityHint="Removes this task from the checklist"
              onPress={() => onDeleteTask(task.id)}
              style={styles.deleteIconBtn}
            >
              <Ionicons name="close" size={16} color={theme.colors.onSurfaceMuted} />
            </Pressable>
          )}
        </View>
      ))}

      {editable && onAddTask && (
        <View style={styles.addSection}>
          <View style={styles.addRow}>
            <TextInput
              accessibilityLabel="Add checklist task"
              value={newTaskText}
              onChangeText={setNewTaskText}
              maxLength={120}
              placeholder="Add to-do or daily habit..."
              placeholderTextColor={theme.colors.onSurfaceMuted}
              onSubmitEditing={handleSubmit}
              returnKeyType="done"
              style={[
                styles.addInput,
                {
                  color: journalFont.inkColor,
                  fontFamily: journalFont.fontFamily,
                  borderBottomColor: theme.colors.outline,
                },
              ]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add task item"
              onPress={handleSubmit}
              disabled={!newTaskText.trim()}
              style={[
                styles.addBtn,
                {
                  backgroundColor: theme.colors.primary,
                  borderRadius: theme.radii.sm,
                  opacity: newTaskText.trim() ? 1 : 0.4,
                },
              ]}
            >
              <Ionicons name="add" size={18} color={theme.colors.onPrimary} />
            </Pressable>
          </View>

          <View style={styles.habitTagsRow}>
            {DEFAULT_HABIT_TAGS.map((tag) => {
              const active = selectedHabit === tag.key;
              return (
                <Pressable
                  key={tag.key}
                  accessibilityRole="button"
                  accessibilityLabel={`Tag habit ${tag.label}`}
                  accessibilityState={{ selected: active }}
                  onPress={() =>
                    setSelectedHabit(active ? null : tag.key)
                  }
                  style={[
                    styles.habitTagPill,
                    {
                      backgroundColor: active
                        ? theme.colors.notebook.violet
                        : theme.colors.surface,
                      borderColor: theme.colors.outline,
                      borderRadius: theme.radii.full,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      color: active ? theme.colors.onPrimary : theme.colors.onSurfaceMuted,
                      fontFamily: theme.fonts.uiMedium,
                    }}
                  >
                    #{tag.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    gap: 4,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  heading: {
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: NOTEBOOK_LINE_HEIGHT,
    paddingVertical: 2,
    gap: 8,
    borderBottomWidth: 0.5,
  },
  checkboxHitTarget: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  squareBox: {
    width: 18,
    height: 18,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskTitle: {
    flex: 1,
  },
  habitBadge: {
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  habitBadgeText: {
    fontSize: 11,
  },
  deleteIconBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addSection: {
    marginTop: 6,
    gap: 6,
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addInput: {
    flex: 1,
    fontSize: 16,
    borderBottomWidth: 1,
    paddingVertical: 4,
    minHeight: 48,
  },
  addBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  habitTagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  habitTagPill: {
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    minHeight: 48,
    justifyContent: 'center',
  },
});
