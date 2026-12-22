import React, { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NOTEBOOK_LINE_HEIGHT, useTheme } from '@/src/theme';

export interface TagChipsInputProps {
  tagsText: string;
  onChangeTagsText: (next: string) => void;
  editable?: boolean;
}

export function parseTagsList(tagsText: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tagsText.split(',')) {
    const clean = raw.trim().replace(/^#+/, '').toLowerCase();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

export function TagChipsInput({
  tagsText,
  onChangeTagsText,
  editable = true,
}: TagChipsInputProps) {
  const theme = useTheme();
  const [isAdding, setIsAdding] = useState(false);
  const [draftTag, setDraftTag] = useState('');
  const draftTagRef = useRef('');

  const tags = useMemo(() => parseTagsList(tagsText), [tagsText]);

  const handleRemoveTag = (tag: string) => {
    if (!editable) return;
    const remaining = tags.filter((t) => t !== tag);
    onChangeTagsText(remaining.join(', '));
  };

  const handleCommitTag = (submittedText?: string) => {
    const source = typeof submittedText === 'string' ? submittedText : draftTagRef.current;
    const cleaned = source.trim().replace(/^#+/, '').toLowerCase();
    if (cleaned) {
      const merged = Array.from(new Set([...tags, cleaned]));
      onChangeTagsText(merged.join(', '));
    }
    draftTagRef.current = '';
    setDraftTag('');
    setIsAdding(false);
  };

  return (
    <View
      style={[
        styles.container,
        { borderBottomColor: theme.colors.outline },
      ]}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollRow}
      >
        {tags.map((tag) => (
          <View
            key={tag}
            style={[
              styles.chip,
              {
                backgroundColor: theme.colors.background,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.full,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium },
              ]}
            >
              #{tag}
            </Text>
            {editable && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove tag ${tag}`}
                hitSlop={6}
                onPress={() => handleRemoveTag(tag)}
              >
                <Ionicons name="close" size={12} color={theme.colors.onSurfaceMuted} />
              </Pressable>
            )}
          </View>
        ))}

        {editable && !isAdding && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add memory tag"
            onPress={() => setIsAdding(true)}
            style={[
              styles.addChip,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.full,
              },
            ]}
          >
            <Ionicons name="add" size={13} color={theme.colors.primary} />
            <Text
              style={[
                styles.addChipText,
                { color: theme.colors.primary, fontFamily: theme.fonts.uiSemiBold },
              ]}
            >
              Tag
            </Text>
          </Pressable>
        )}

        {editable && isAdding && (
          <View
            style={[
              styles.inputPill,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.primary,
                borderRadius: theme.radii.full,
              },
            ]}
          >
            <TextInput
              accessibilityLabel="Memory tag input"
              value={draftTag}
              onChangeText={(val) => {
                draftTagRef.current = val;
                setDraftTag(val);
              }}
              placeholder="tag name..."
              placeholderTextColor={theme.colors.onSurfaceMuted}
              autoFocus
              autoCapitalize="none"
              returnKeyType="done"
              onSubmitEditing={(e) => handleCommitTag(e.nativeEvent?.text)}
              onBlur={() => handleCommitTag()}
              style={[
                styles.tagTextInput,
                { color: theme.colors.onSurface, fontFamily: theme.fonts.ui },
              ]}
            />
          </View>
        )}

        {!editable && tags.length === 0 && (
          <Text
            style={{
              color: theme.colors.onSurfaceMuted,
              fontFamily: theme.fonts.ui,
              fontSize: 12,
            }}
          >
            No tags
          </Text>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: NOTEBOOK_LINE_HEIGHT,
    justifyContent: 'center',
    borderBottomWidth: 1,
    paddingVertical: 3,
  },
  scrollRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
  },
  addChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderWidth: 1,
  },
  addChipText: {
    fontSize: 12,
  },
  inputPill: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 2,
    minWidth: 110,
  },
  tagTextInput: {
    fontSize: 12,
    padding: 0,
    minHeight: 20,
  },
});
