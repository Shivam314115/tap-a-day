import React, { useMemo } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import {
  NOTEBOOK_LINE_HEIGHT,
  getJournalFontOption,
  getPenTipOption,
  resolveJournalFontFace,
  useJournalFont,
  useTheme,
} from '@/src/theme';
import { parseRichSpansFromMeta } from '@/src/features/memories/richText';
import { LocalMemory, LocalMemoryItem } from '@/src/features/memories/localMemoryRepository';
import { LocalTask } from '@/src/features/tasks/taskRepository';
import { LocalMediaUpload } from '@/src/features/photos';
import { resolveMediaDisplayUri } from '@/src/features/media/resolveMediaUri';
import { CanvasItemKind, tidyCanvasItems } from '@/src/features/memories/canvasLayout';
import { NotebookBackground } from './NotebookBackground';
import { VideoMemoryCard } from './VideoMemoryCard';
import { VoiceNoteCard } from './VoiceNoteCard';
import { NotebookChecklist } from './NotebookChecklist';

export const DAY_CANVAS_BASE_WIDTH = 960;
export const DAY_CANVAS_MIN_HEIGHT = 1200;

interface ParsedItemMeta {
  kind?: string;
  width?: number;
  height?: number;
  rotationDeg?: number;
  zIndex?: number;
  strokes?: { d: string; color: string; strokeWidth: number; strokeOpacity?: number }[];
}

export interface ResolvedCanvasElement {
  item: LocalMemoryItem;
  kind: CanvasItemKind | 'drawing';
  x: number;
  y: number;
  width: number;
  height: number;
  rotationDeg: number;
  zIndex: number;
  meta: ParsedItemMeta;
}

export function parseCanvasItemMeta(raw?: string | null): ParsedItemMeta {
  if (!raw) return {};
  try {
    return JSON.parse(raw) as ParsedItemMeta;
  } catch {
    return {};
  }
}

/**
 * Resolves read-only spatial canvas positions, sizes, and z-order.
 * Older items without saved (pos_x, pos_y) are automatically laid out with Tidy Page rules.
 */
export function resolveDayCanvasElements(
  items: LocalMemoryItem[],
  minimumContentY = 420,
): { elements: ResolvedCanvasElement[]; canvasHeight: number } {
  const visualItems = items.filter((item) => {
    if (item.item_type === 'place') return false;
    const meta = parseCanvasItemMeta(item.item_meta);
    if (item.item_type === 'text' && meta.kind !== 'floating_note') return false;
    return true;
  });

  const positioned: ResolvedCanvasElement[] = [];
  const unpositionedInput: {
    id: string;
    kind: CanvasItemKind;
    x: number;
    y: number;
    item: LocalMemoryItem;
    meta: ParsedItemMeta;
  }[] = [];

  for (const item of visualItems) {
    const meta = parseCanvasItemMeta(item.item_meta);
    const isDrawing = meta.kind === 'drawing';
    const isFloatingNote = item.item_type === 'text' && meta.kind === 'floating_note';
    const kind: CanvasItemKind | 'drawing' = isDrawing
      ? 'drawing'
      : isFloatingNote
        ? 'note'
        : item.item_type === 'video'
          ? 'video'
          : item.item_type === 'voice'
            ? 'voice'
            : 'photo';

    const defaultW =
      kind === 'voice' ? 196 : kind === 'note' ? 176 : kind === 'drawing' ? 320 : 156;
    const defaultH =
      kind === 'voice' ? 96 : kind === 'note' ? 110 : kind === 'drawing' ? 240 : 158;

    if (typeof item.pos_x === 'number' && typeof item.pos_y === 'number') {
      positioned.push({
        item,
        kind,
        x: item.pos_x,
        y: item.pos_y,
        width: meta.width ?? defaultW,
        height: meta.height ?? defaultH,
        rotationDeg: meta.rotationDeg ?? 0,
        zIndex: meta.zIndex ?? item.order_index ?? 0,
        meta,
      });
    } else if (kind !== 'drawing') {
      unpositionedInput.push({
        id: item.id,
        kind,
        x: 360,
        y: minimumContentY,
        item,
        meta,
      });
    } else {
      positioned.push({
        item,
        kind: 'drawing',
        x: 40,
        y: minimumContentY,
        width: meta.width ?? 320,
        height: meta.height ?? 240,
        rotationDeg: 0,
        zIndex: meta.zIndex ?? item.order_index ?? 0,
        meta,
      });
    }
  }

  if (unpositionedInput.length > 0) {
    const maxOccupiedY = positioned.reduce(
      (maxY, el) => Math.max(maxY, el.y + el.height + 24),
      minimumContentY,
    );
    const autoPlaced = tidyCanvasItems(unpositionedInput, maxOccupiedY);
    for (const placed of autoPlaced) {
      const defaultW =
        placed.kind === 'voice' ? 196 : placed.kind === 'note' ? 176 : 156;
      const defaultH =
        placed.kind === 'voice' ? 96 : placed.kind === 'note' ? 110 : 158;
      positioned.push({
        item: placed.item,
        kind: placed.kind,
        x: placed.x,
        y: placed.y,
        width: placed.meta.width ?? defaultW,
        height: placed.meta.height ?? defaultH,
        rotationDeg: placed.meta.rotationDeg ?? 0,
        zIndex: placed.meta.zIndex ?? placed.item.order_index ?? 0,
        meta: placed.meta,
      });
    }
  }

  positioned.sort((a, b) => a.zIndex - b.zIndex || a.item.order_index - b.item.order_index);

  const bottomEdge = positioned.reduce(
    (maxY, el) => Math.max(maxY, el.y + el.height + 120),
    DAY_CANVAS_MIN_HEIGHT,
  );

  return { elements: positioned, canvasHeight: Math.max(DAY_CANVAS_MIN_HEIGHT, bottomEdge) };
}

export interface DayCanvasViewProps {
  memory: LocalMemory | null;
  items: LocalMemoryItem[];
  tasks: LocalTask[];
  tags: string[];
  uploads: LocalMediaUpload[];
  signedUrls: Record<string, string>;
  onPressPhoto: (photo: { id: string; uri: string; caption?: string | null }) => void;
}

export const DayCanvasView: React.FC<DayCanvasViewProps> = ({
  memory,
  items,
  tasks,
  tags,
  uploads,
  signedUrls,
  onPressPhoto,
}) => {
  const theme = useTheme();
  const journalFont = useJournalFont();
  const { width: windowWidth } = useWindowDimensions();

  const availableWidth = Math.max(280, windowWidth - 24);
  const autoFitScale = Math.min(1, availableWidth / DAY_CANVAS_BASE_WIDTH);

  const mainTextItems = useMemo(
    () =>
      items.filter((i) => {
        if (i.item_type !== 'text') return false;
        const meta = parseCanvasItemMeta(i.item_meta);
        return meta.kind !== 'floating_note';
      }),
    [items],
  );

  const estimatedWritingHeight = useMemo(() => {
    const lineEstimate = mainTextItems.reduce((sum, item) => {
      const text = item.text_content ?? '';
      return sum + Math.max(2, Math.ceil(text.length / 36)) * NOTEBOOK_LINE_HEIGHT;
    }, 120);
    return lineEstimate + tasks.length * 40 + (tags.length > 0 ? 48 : 0);
  }, [mainTextItems, tasks.length, tags.length]);

  const { elements } = useMemo(
    () => resolveDayCanvasElements(items, Math.max(360, estimatedWritingHeight)),
    [items, estimatedWritingHeight],
  );

  const normalizedCollage = useMemo(() => {
    if (elements.length === 0) {
      return { offsetElY: 0, collageHeight: 0 };
    }
    const minElY = Math.min(...elements.map((e) => e.y));
    const offsetElY = minElY > 16 ? minElY - 16 : 0;
    const collageHeight = Math.max(
      240,
      elements.reduce((maxY, e) => Math.max(maxY, e.y - offsetElY + e.height + 24), 240),
    );
    return { offsetElY, collageHeight };
  }, [elements]);

  const hasWritingHeader = Boolean(
    memory?.title || tags.length > 0 || mainTextItems.length > 0 || tasks.length > 0,
  );
  const scaledWidth = Math.round(DAY_CANVAS_BASE_WIDTH * autoFitScale);
  const scaledHeight = Math.round(normalizedCollage.collageHeight * autoFitScale);

  return (
    <View
      testID="day-canvas-readonly"
      accessibilityLabel="Saved notebook canvas page view"
      style={styles.rootColumn}
    >
      {hasWritingHeader && (
        <NotebookBackground
          variant="fullNotebook"
          marginLeft={34}
          style={styles.readableWritingSheet}
        >
          <View style={styles.readableWritingInner}>
            {memory?.title ? (
              <Text
                style={[
                  styles.titleText,
                  {
                    color: journalFont.inkColor,
                    fontFamily: journalFont.fontFamily,
                  },
                ]}
              >
                {memory.title}
              </Text>
            ) : null}

            {tags.length > 0 && (
              <View style={styles.tagsRow}>
                {tags.map((tag) => (
                  <Text
                    key={tag}
                    style={[
                      styles.tagPill,
                      {
                        color: theme.colors.onSurfaceMuted,
                        backgroundColor: theme.colors.surfaceVariant,
                        fontFamily: theme.fonts.uiMedium,
                      },
                    ]}
                  >
                    #{tag}
                  </Text>
                ))}
              </View>
            )}

            {mainTextItems.map((item) => {
              const richSpans = item.text_content
                ? parseRichSpansFromMeta(item.item_meta, item.text_content)
                : undefined;
              return (
                <Text
                  key={item.id}
                  style={[
                    styles.bodyText,
                    {
                      color: journalFont.inkColor,
                      fontFamily: journalFont.fontFamily,
                      fontSize: journalFont.fontSize,
                      lineHeight: NOTEBOOK_LINE_HEIGHT,
                    },
                  ]}
                >
                  {richSpans
                    ? richSpans.map((span, idx) => {
                        const spanFontId = span.fontId ?? journalFont.id;
                        const spanFontOpt = getJournalFontOption(spanFontId);
                        const spanTip = getPenTipOption(
                          span.penTipId ?? journalFont.penTipId,
                        );
                        const spanColor = span.inkColorId
                          ? theme.colors.notebook.inkColors[span.inkColorId]
                          : journalFont.inkColor;
                        const face = resolveJournalFontFace(
                          spanFontId,
                          span.bold,
                          span.italic,
                        );
                        return (
                          <Text
                            key={`${item.id}-rs-${idx}`}
                            style={{
                              color: spanColor,
                              fontFamily: face.fontFamily,
                              fontWeight: face.fontWeight,
                              fontStyle: face.fontStyle,
                              fontSize: spanFontOpt.fontSize + spanTip.fontSizeDelta,
                              lineHeight: NOTEBOOK_LINE_HEIGHT,
                              letterSpacing: spanTip.letterSpacing,
                              backgroundColor:
                                span.highlight || spanTip.highlightBand
                                  ? theme.colors.notebook.highlight
                                  : undefined,
                            }}
                          >
                            {span.text}
                          </Text>
                        );
                      })
                    : item.text_content}
                </Text>
              );
            })}

            {tasks.length > 0 && (
              <NotebookChecklist
                tasks={tasks}
                editable={false}
                onToggleTask={() => {}}
                onAddTask={() => {}}
                onDeleteTask={() => {}}
              />
            )}
          </View>
        </NotebookBackground>
      )}

      {elements.length > 0 && (
        <View
          style={[
            styles.outerFrame,
            {
              width: scaledWidth,
              height: scaledHeight,
              borderColor: theme.colors.outline,
            },
          ]}
        >
          <View
            style={{
              width: DAY_CANVAS_BASE_WIDTH,
              height: normalizedCollage.collageHeight,
              transform: [
                { translateX: (DAY_CANVAS_BASE_WIDTH * (autoFitScale - 1)) / 2 },
                {
                  translateY:
                    (normalizedCollage.collageHeight * (autoFitScale - 1)) / 2,
                },
                { scale: autoFitScale },
              ],
            }}
          >
            <NotebookBackground
              variant="plainPaper"
              style={{
                width: DAY_CANVAS_BASE_WIDTH,
                height: normalizedCollage.collageHeight,
              }}
            >
              <View style={{ width: DAY_CANVAS_BASE_WIDTH, height: normalizedCollage.collageHeight, position: 'relative' }}>
                {elements.map((el) => {
                  const topY = Math.max(0, el.y - normalizedCollage.offsetElY);
                  const transform = el.rotationDeg
                    ? [{ rotate: `${el.rotationDeg}deg` }]
                    : undefined;

                  if (el.kind === 'drawing') {
                    const strokes = el.meta.strokes ?? [];
                    return (
                      <View
                        key={el.item.id}
                        pointerEvents="none"
                        style={[
                          styles.absElement,
                          {
                            left: el.x,
                            top: topY,
                            width: el.width,
                            height: el.height,
                            zIndex: el.zIndex,
                          },
                        ]}
                      >
                        <Svg width={el.width} height={el.height}>
                          {strokes.map((st, idx) => (
                            <Path
                              key={idx}
                              d={st.d}
                              stroke={st.color}
                              strokeWidth={st.strokeWidth}
                              strokeOpacity={st.strokeOpacity ?? 1}
                              fill="none"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          ))}
                        </Svg>
                      </View>
                    );
                  }

                  if (el.kind === 'note') {
                    return (
                      <View
                        key={el.item.id}
                        style={[
                          styles.absElement,
                          styles.floatingNoteCard,
                          theme.shadows.paper,
                          {
                            left: el.x,
                            top: topY,
                            width: el.width,
                            minHeight: el.height,
                            zIndex: el.zIndex,
                            backgroundColor: theme.colors.notebook.tapePeach,
                            borderColor: theme.colors.outline,
                            borderRadius: theme.radii.sm,
                            transform,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.noteText,
                            {
                              color: journalFont.inkColor,
                              fontFamily: journalFont.fontFamily,
                            },
                          ]}
                        >
                          {el.item.text_content}
                        </Text>
                      </View>
                    );
                  }

                  if (el.kind === 'photo') {
                    const upload = uploads.find((u) => u.item_id === el.item.id);
                    const fullUri = resolveMediaDisplayUri({
                      mediaPath: el.item.media_path,
                      localUploadUri: upload?.local_uri,
                      signedUrl: signedUrls[el.item.id],
                    });
                    const thumbUri =
                      resolveMediaDisplayUri({
                        mediaPath: el.item.thumbnail_path ?? el.item.media_path,
                        localUploadUri: upload?.local_uri,
                        signedUrl: signedUrls[el.item.id],
                      }) ?? fullUri;
                    return (
                      <Pressable
                        key={el.item.id}
                        accessibilityRole="button"
                        accessibilityLabel={el.item.text_content || 'Open photo'}
                        onPress={() => {
                          if (fullUri) {
                            onPressPhoto({
                              id: el.item.id,
                              uri: fullUri,
                              caption: el.item.text_content,
                            });
                          }
                        }}
                        style={[
                          styles.absElement,
                          styles.polaroidCard,
                          theme.shadows.paper,
                          {
                            left: el.x,
                            top: topY,
                            width: el.width,
                            zIndex: el.zIndex,
                            backgroundColor: theme.colors.notebook.polaroidFrame,
                            borderColor: theme.colors.outline,
                            transform,
                          },
                        ]}
                      >
                        {thumbUri ? (
                          <Image
                            source={{ uri: thumbUri }}
                            style={{ width: el.width - 16, height: Math.max(96, el.height - 42) }}
                            resizeMode="cover"
                          />
                        ) : (
                          <View
                            style={[
                              styles.photoMissing,
                              {
                                width: el.width - 16,
                                height: Math.max(96, el.height - 42),
                                backgroundColor: theme.colors.surfaceVariant,
                              },
                            ]}
                          >
                            <Ionicons name="image-outline" size={24} color={theme.colors.onSurfaceMuted} />
                          </View>
                        )}
                        {el.item.text_content ? (
                          <Text
                            numberOfLines={2}
                            style={[
                              styles.polaroidCaption,
                              { color: theme.colors.onSurface, fontFamily: journalFont.fontFamily },
                            ]}
                          >
                            {el.item.text_content}
                          </Text>
                        ) : null}
                      </Pressable>
                    );
                  }

                  if (el.kind === 'video') {
                    const upload = uploads.find((u) => u.item_id === el.item.id);
                    const uri = resolveMediaDisplayUri({
                      mediaPath: el.item.media_path,
                      localUploadUri: upload?.local_uri,
                      signedUrl: signedUrls[el.item.id],
                    });
                    return (
                      <View
                        key={el.item.id}
                        style={[
                          styles.absElement,
                          {
                            left: el.x,
                            top: topY,
                            width: el.width,
                            zIndex: el.zIndex,
                            transform,
                          },
                        ]}
                      >
                        <VideoMemoryCard
                          uri={uri || ''}
                          durationSec={el.item.duration_sec}
                          caption={el.item.text_content}
                        />
                      </View>
                    );
                  }

                  const voiceUri = resolveMediaDisplayUri({
                    mediaPath: el.item.media_path,
                    signedUrl: signedUrls[el.item.id],
                  });
                  return (
                    <View
                      key={el.item.id}
                      style={[
                        styles.absElement,
                        {
                          left: el.x,
                          top: topY,
                          width: el.width,
                          zIndex: el.zIndex,
                          transform,
                        },
                      ]}
                    >
                      <VoiceNoteCard
                        uri={voiceUri || ''}
                        durationSec={el.item.duration_sec ?? 15}
                        caption={el.item.text_content ?? undefined}
                      />
                    </View>
                  );
                })}
              </View>
            </NotebookBackground>
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  rootColumn: {
    width: '100%',
    gap: 12,
  },
  readableWritingSheet: {
    borderRadius: 6,
    overflow: 'hidden',
  },
  readableWritingInner: {
    paddingLeft: 46,
    paddingRight: 18,
    paddingTop: 14,
    paddingBottom: 16,
    gap: 10,
  },
  outerFrame: {
    alignSelf: 'center',
    overflow: 'hidden',
    marginVertical: 4,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sheetInner: {
    paddingLeft: 46,
    paddingRight: 28,
    paddingTop: NOTEBOOK_LINE_HEIGHT,
    position: 'relative',
  },
  writingColumn: {
    width: 340,
    gap: 10,
  },
  titleText: {
    fontSize: 26,
    lineHeight: NOTEBOOK_LINE_HEIGHT,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tagPill: {
    fontSize: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  bodyText: {
    marginBottom: 8,
  },
  absElement: {
    position: 'absolute',
  },
  floatingNoteCard: {
    padding: 10,
    borderWidth: 1,
  },
  noteText: {
    fontSize: 16,
    lineHeight: 22,
  },
  polaroidCard: {
    padding: 8,
    borderWidth: 1,
    borderRadius: 4,
    alignItems: 'center',
  },
  photoMissing: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  polaroidCaption: {
    fontSize: 14,
    marginTop: 6,
    textAlign: 'center',
  },
});
