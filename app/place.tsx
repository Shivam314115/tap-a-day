import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { format, parseISO } from 'date-fns';
import { useTheme } from '@/src/theme';
import {
  MapPreview,
  NotebookBackground,
  PaperSurface,
} from '@/src/components';
import { platformLocation, ILocationCoords } from '@/src/platform/location';
import {
  localMemoryRepository,
  LocalMemory,
  LocalMemoryItem,
} from '@/src/features/memories/localMemoryRepository';
import { syncQueueRepository } from '@/src/features/sync/syncQueueRepository';
import { syncWorker } from '@/src/features/sync/syncWorker';
import { crypto } from '@/src/platform';
import { useAuthStore } from '@/src/features/auth';
import { isMemoryDateLocked } from '@/src/utils/dateLimits';

const QUICK_SUGGESTIONS = ['Home', 'Work', 'Favorite Spot', 'On the Road'];

export default function PlaceScreen() {
  const theme = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ date?: string }>();
  const { user } = useAuthStore();

  const selectedDate = params.date || format(new Date(), 'yyyy-MM-dd');
  const isLocked = isMemoryDateLocked(selectedDate);
  const [placeName, setPlaceName] = useState('');
  const [coords, setCoords] = useState<ILocationCoords | null>(null);
  const [isDetecting, setIsDetecting] = useState(false);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [hasExistingPlace, setHasExistingPlace] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    async function loadExistingPlace() {
      try {
        const memory = await localMemoryRepository.getMemoryByDate(selectedDate);
        if (!isMounted) return;

        if (memory?.place_name) {
          setPlaceName(memory.place_name);
          setHasExistingPlace(true);
          if (
            typeof memory.latitude === 'number' &&
            typeof memory.longitude === 'number'
          ) {
            setCoords({ lat: memory.latitude, lng: memory.longitude });
          }
          return;
        }

        if (memory?.id) {
          const items = await localMemoryRepository.getItemsByMemoryId(memory.id);
          if (!isMounted) return;
          const placeItem = items.find((i) => i.item_type === 'place');
          if (placeItem?.place_name) {
            setPlaceName(placeItem.place_name);
            setHasExistingPlace(true);
            if (
              typeof placeItem.latitude === 'number' &&
              typeof placeItem.longitude === 'number'
            ) {
              setCoords({ lat: placeItem.latitude, lng: placeItem.longitude });
            }
          }
        }
      } catch {
        // Fallback
      }
    }

    void loadExistingPlace();
    return () => {
      isMounted = false;
    };
  }, [selectedDate]);

  const handleAutoDetect = async () => {
    setIsDetecting(true);
    setStatusMessage(null);
    setPermissionDenied(false);

    try {
      const hasPermission = await platformLocation.requestPermissionsAsync();
      if (!isMountedRef.current) return;

      if (!hasPermission) {
        setPermissionDenied(true);
        setStatusMessage(null);
        setIsDetecting(false);
        return;
      }

      const detected = await platformLocation.detectPlaceAsync();
      if (!isMountedRef.current) return;

      if (detected) {
        setPlaceName(detected.placeName);
        setCoords(detected.coords);
        setStatusMessage('Location detected successfully.');
      } else {
        setStatusMessage('Could not retrieve current location. Please type a place name.');
      }
    } catch {
      if (isMountedRef.current) {
        setStatusMessage('Location lookup failed. Please type a place name.');
      }
    } finally {
      if (isMountedRef.current) {
        setIsDetecting(false);
      }
    }
  };

  const handleLookupCoords = async () => {
    if (!placeName.trim() || isLookingUp) return;
    setIsLookingUp(true);
    setStatusMessage(null);

    try {
      const result = await platformLocation.geocodeAsync(placeName.trim());
      if (!isMountedRef.current) return;

      if (result) {
        setCoords(result);
        setStatusMessage('Coordinates found for this place.');
      } else {
        setStatusMessage('Could not pinpoint coordinates. Location will still be saved as typed.');
      }
    } catch {
      if (isMountedRef.current) {
        setStatusMessage('Could not pinpoint coordinates. Location will still be saved as typed.');
      }
    } finally {
      if (isMountedRef.current) {
        setIsLookingUp(false);
      }
    }
  };

  const handleSavePlace = async () => {
    if (isLocked) {
      setStatusMessage('Memories older than 30 days cannot be edited.');
      return;
    }
    if (!placeName.trim() || isSaving) return;
    setIsSaving(true);
    setStatusMessage(null);

    try {
      const now = new Date().toISOString();
      let memory = await localMemoryRepository.getMemoryByDate(selectedDate);
      let memoryId = memory?.id;

      if (!memory) {
        memoryId = crypto.generateUUID();
        memory = {
          id: memoryId,
          owner_id: user?.id || 'offline_user',
          date: selectedDate,
          title: null,
          mood: null,
          place_name: placeName.trim(),
          latitude: coords?.lat ?? null,
          longitude: coords?.lng ?? null,
          is_highlight: false,
          sync_status: 'pending_insert',
          created_at: now,
          updated_at: now,
        };
      } else {
        memory = {
          ...memory,
          place_name: placeName.trim(),
          latitude: coords?.lat ?? null,
          longitude: coords?.lng ?? null,
          sync_status: 'pending_update',
          updated_at: now,
        };
      }

      await localMemoryRepository.saveMemory(memory);

      await syncQueueRepository.enqueue({
        entity_type: 'memory',
        entity_id: memoryId!,
        operation: memory.sync_status === 'pending_insert' ? 'insert' : 'update',
        payload: JSON.stringify(memory),
      });

      const existingItems = await localMemoryRepository.getItemsByMemoryId(memoryId!);
      const existingPlaceItem = existingItems.find((i) => i.item_type === 'place');
      const itemId = existingPlaceItem?.id || crypto.generateUUID();

      const placeItemRecord: LocalMemoryItem = {
        id: itemId,
        memory_id: memoryId!,
        item_type: 'place',
        text_content: null,
        media_path: null,
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
        place_name: placeName.trim(),
        duration_sec: null,
        order_index: existingPlaceItem?.order_index ?? existingItems.length,
        sync_status: 'pending_insert',
        created_at: existingPlaceItem?.created_at || now,
        updated_at: now,
      };

      await localMemoryRepository.saveItem(placeItemRecord);

      await syncQueueRepository.enqueue({
        entity_type: 'memory_item',
        entity_id: itemId,
        operation: existingPlaceItem ? 'update' : 'insert',
        payload: JSON.stringify(placeItemRecord),
      });

      void syncWorker.triggerSync();

      router.replace({
        pathname: '/day/[date]' as any,
        params: { date: selectedDate },
      });
    } catch (err: any) {
      if (isMountedRef.current) {
        setStatusMessage(err?.message || 'Failed to save place. Please try again.');
        setIsSaving(false);
      }
    }
  };

  const handleRemovePlace = async () => {
    if (isLocked) {
      setStatusMessage('Memories older than 30 days cannot be edited.');
      return;
    }
    setIsSaving(true);
    setStatusMessage(null);

    try {
      const memory = await localMemoryRepository.getMemoryByDate(selectedDate);
      if (memory) {
        const updatedMem: LocalMemory = {
          ...memory,
          place_name: null,
          latitude: null,
          longitude: null,
          sync_status: 'pending_update',
          updated_at: new Date().toISOString(),
        };
        await localMemoryRepository.saveMemory(updatedMem);

        await syncQueueRepository.enqueue({
          entity_type: 'memory',
          entity_id: memory.id,
          operation: 'update',
          payload: JSON.stringify(updatedMem),
        });

        const items = await localMemoryRepository.getItemsByMemoryId(memory.id);
        const placeItems = items.filter((i) => i.item_type === 'place');
        for (const pi of placeItems) {
          await localMemoryRepository.deleteItem(pi.id);
          await syncQueueRepository.enqueue({
            entity_type: 'memory_item',
            entity_id: pi.id,
            operation: 'delete',
            payload: JSON.stringify({ id: pi.id, memory_id: memory.id }),
          });
        }

        void syncWorker.triggerSync();
      }

      router.replace({
        pathname: '/day/[date]' as any,
        params: { date: selectedDate },
      });
    } catch (err: any) {
      if (isMountedRef.current) {
        setStatusMessage(err?.message || 'Failed to remove place.');
        setIsSaving(false);
      }
    }
  };

  const formattedDate = format(parseISO(selectedDate), 'EEEE, MMMM d, yyyy');

  return (
    <NotebookBackground variant="subtlePaper">
      <SafeAreaView style={styles.safeArea}>
        {/* Header */}
        <View
          style={[
            styles.header,
            {
              backgroundColor: theme.colors.surface,
              borderBottomColor: theme.colors.outline,
            },
          ]}
        >
          <Pressable
            accessible
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            style={({ pressed }) => [
              styles.backButton,
              { opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Ionicons name="arrow-back" size={24} color={theme.colors.onSurface} />
          </Pressable>

          <View style={styles.headerTitleContainer}>
            <Text
              style={[
                styles.headerTitle,
                { color: theme.colors.onSurface, fontFamily: theme.fonts.handwrittenNeat },
              ]}
            >
              {hasExistingPlace ? 'Edit Place' : 'Add Place'}
            </Text>
            <Text
              style={[
                styles.headerSubtitle,
                { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              {formattedDate}
            </Text>
          </View>

          <View style={styles.headerSpacer} />
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {isLocked && (
            <View
              style={[
                styles.lockedBanner,
                {
                  backgroundColor: theme.colors.surfaceVariant,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.sm,
                },
              ]}
            >
              <Ionicons name="lock-closed" size={18} color={theme.colors.onSurfaceMuted} />
              <Text
                style={[
                  styles.lockedText,
                  { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                ]}
              >
                Memories older than 30 days are locked and cannot be edited.
              </Text>
            </View>
          )}

          {/* Auto-detect card */}
          <PaperSurface style={styles.sectionCard}>
            <Text
              style={[
                styles.cardTitle,
                { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
              ]}
            >
              AUTO-DETECT STAMP
            </Text>
            <Text
              style={[
                styles.cardSubtitle,
                { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              Use GPS to detect where you are right now.
            </Text>

            <Pressable
              accessible
              accessibilityRole="button"
              accessibilityLabel="Auto-detect current location"
              disabled={isDetecting || isLocked}
              onPress={handleAutoDetect}
              style={({ pressed }) => [
                styles.autoDetectButton,
                {
                  backgroundColor: theme.colors.background,
                  borderColor: theme.colors.primary,
                  borderRadius: theme.radii.sm,
                  opacity: isDetecting || isLocked ? 0.6 : pressed ? 0.8 : 1,
                },
              ]}
            >
              {isDetecting ? (
                <ActivityIndicator size="small" color={theme.colors.primary} />
              ) : (
                <Ionicons
                  name="navigate-circle-outline"
                  size={20}
                  color={theme.colors.primary}
                  style={styles.buttonIcon}
                />
              )}
              <Text
                style={[
                  styles.autoDetectButtonText,
                  { color: theme.colors.primary, fontFamily: theme.fonts.uiSemiBold },
                ]}
              >
                {isDetecting ? 'Detecting Location...' : 'Detect Current Location'}
              </Text>
            </Pressable>

            {permissionDenied && (
              <View
                style={[
                  styles.noticeBanner,
                  {
                    backgroundColor: theme.colors.surfaceVariant,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.sm,
                  },
                ]}
              >
                <Ionicons
                  name="information-circle-outline"
                  size={18}
                  color={theme.colors.onSurfaceMuted}
                  style={styles.noticeIcon}
                />
                <Text
                  style={[
                    styles.noticeText,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                  ]}
                >
                  Location permission not granted. You can still type any place name below.
                </Text>
              </View>
            )}
          </PaperSurface>

          {/* Manual entry card */}
          <PaperSurface style={styles.sectionCard}>
            <Text
              style={[
                styles.cardTitle,
                { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
              ]}
            >
              PLACE NAME
            </Text>
            <Text
              style={[
                styles.cardSubtitle,
                { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              Type any city, landmark, or meaningful place.
            </Text>

            <View
              style={[
                styles.inputWrapper,
                {
                  backgroundColor: theme.colors.background,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.sm,
                },
              ]}
            >
              <Ionicons
                name="location-outline"
                size={20}
                color={theme.colors.primary}
                style={styles.inputIcon}
              />
              <TextInput
                accessible
                accessibilityLabel="Place name input"
                placeholder="e.g. Baga Beach, Goa, or Grandma's House"
                placeholderTextColor={theme.colors.onSurfaceMuted}
                value={placeName}
                editable={!isLocked}
                onChangeText={(text) => {
                  setPlaceName(text);
                  if (coords) setCoords(null);
                }}
                style={[
                  styles.textInput,
                  { color: theme.colors.onSurface, fontFamily: theme.fonts.ui },
                ]}
              />
              {placeName.length > 0 && !isLocked && (
                <Pressable
                  accessible
                  accessibilityRole="button"
                  accessibilityLabel="Clear place name"
                  onPress={() => {
                    setPlaceName('');
                    setCoords(null);
                  }}
                  style={styles.clearButton}
                >
                  <Ionicons
                    name="close-circle"
                    size={18}
                    color={theme.colors.onSurfaceMuted}
                  />
                </Pressable>
              )}
            </View>

            {/* Quick suggestions */}
            <View style={styles.suggestionsRow}>
              {QUICK_SUGGESTIONS.map((suggestion) => (
                <Pressable
                  key={suggestion}
                  accessible
                  accessibilityRole="button"
                  accessibilityLabel={`Use suggestion ${suggestion}`}
                  disabled={isLocked}
                  onPress={() => {
                    setPlaceName(suggestion);
                    setCoords(null);
                  }}
                  style={({ pressed }) => [
                    styles.suggestionChip,
                    {
                      backgroundColor:
                        placeName === suggestion
                          ? theme.colors.primary
                          : theme.colors.background,
                      borderColor:
                        placeName === suggestion
                          ? theme.colors.inkOutline
                          : theme.colors.outline,
                      borderRadius: theme.radii.full,
                      opacity: isLocked ? 0.5 : pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.suggestionText,
                      {
                        color:
                          placeName === suggestion
                            ? theme.colors.onPrimary
                            : theme.colors.onSurface,
                        fontFamily: theme.fonts.uiMedium,
                      },
                    ]}
                  >
                    {suggestion}
                  </Text>
                </Pressable>
              ))}
            </View>

            {placeName.trim().length > 0 && !coords && (
              <Pressable
                accessible
                accessibilityRole="button"
                accessibilityLabel="Look up coordinates"
                disabled={isLookingUp}
                onPress={handleLookupCoords}
                style={({ pressed }) => [
                  styles.lookupButton,
                  {
                    backgroundColor: theme.colors.background,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.sm,
                    opacity: isLookingUp ? 0.6 : pressed ? 0.8 : 1,
                  },
                ]}
              >
                {isLookingUp ? (
                  <ActivityIndicator size="small" color={theme.colors.onSurface} />
                ) : (
                  <Ionicons
                    name="search-outline"
                    size={16}
                    color={theme.colors.onSurface}
                    style={styles.buttonIcon}
                  />
                )}
                <Text
                  style={[
                    styles.lookupButtonText,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  {isLookingUp ? 'Searching coordinates...' : 'Pin on Map'}
                </Text>
              </Pressable>
            )}
          </PaperSurface>

          {/* Map Preview */}
          {placeName.trim().length > 0 && (
            <View style={styles.previewSection}>
              <Text
                style={[
                  styles.previewHeading,
                  { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiBold },
                ]}
              >
                STAMP PREVIEW
              </Text>
              <MapPreview
                placeName={placeName.trim()}
                latitude={coords?.lat}
                longitude={coords?.lng}
              />
            </View>
          )}

          {statusMessage && (
            <Text
              style={[
                styles.statusText,
                { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
              ]}
            >
              {statusMessage}
            </Text>
          )}

          {/* Action Buttons */}
          <View style={styles.bottomActions}>
            <Pressable
              accessible
              accessibilityRole="button"
              accessibilityLabel="Save Place"
              disabled={!placeName.trim() || isSaving || isLocked}
              onPress={handleSavePlace}
              style={({ pressed }) => [
                styles.primaryButton,
                theme.shadows.paper,
                {
                  backgroundColor: theme.colors.primary,
                  borderColor: theme.colors.inkOutline,
                  borderRadius: theme.radii.sm,
                  opacity:
                    !placeName.trim() || isSaving || isLocked
                      ? 0.45
                      : pressed
                        ? 0.85
                        : 1,
                },
              ]}
            >
              {isSaving ? (
                <ActivityIndicator size="small" color={theme.colors.onPrimary} />
              ) : (
                <Ionicons
                  name="checkmark-outline"
                  size={20}
                  color={theme.colors.onPrimary}
                  style={styles.buttonIcon}
                />
              )}
              <Text
                style={[
                  styles.primaryButtonText,
                  { color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold },
                ]}
              >
                Save Place
              </Text>
            </Pressable>

            {hasExistingPlace && !isLocked && (
              <Pressable
                accessible
                accessibilityRole="button"
                accessibilityLabel="Remove Place"
                disabled={isSaving}
                onPress={handleRemovePlace}
                style={({ pressed }) => [
                  styles.removeButton,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.danger,
                    borderRadius: theme.radii.sm,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Ionicons
                  name="trash-outline"
                  size={18}
                  color={theme.colors.danger}
                  style={styles.buttonIcon}
                />
                <Text
                  style={[
                    styles.removeButtonText,
                    { color: theme.colors.danger, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  Remove Place
                </Text>
              </Pressable>
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    </NotebookBackground>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  backButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleContainer: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 22,
    lineHeight: 28,
  },
  headerSubtitle: {
    fontSize: 12,
    marginTop: 1,
  },
  headerSpacer: {
    width: 44,
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 48,
    gap: 16,
  },
  lockedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderWidth: 1,
  },
  lockedText: {
    fontSize: 13,
    flex: 1,
  },
  sectionCard: {
    padding: 16,
    gap: 10,
  },
  cardTitle: {
    fontSize: 11,
    letterSpacing: 0.8,
  },
  cardSubtitle: {
    fontSize: 13,
  },
  autoDetectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderWidth: 1,
    minHeight: 48,
    marginTop: 4,
  },
  autoDetectButtonText: {
    fontSize: 14,
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderWidth: 1,
    marginTop: 4,
  },
  noticeIcon: {
    marginRight: 8,
  },
  noticeText: {
    fontSize: 13,
    flex: 1,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 12,
    minHeight: 48,
  },
  inputIcon: {
    marginRight: 8,
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 10,
  },
  clearButton: {
    padding: 4,
  },
  suggestionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  suggestionChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
  },
  suggestionText: {
    fontSize: 12,
  },
  lookupButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderWidth: 1,
    minHeight: 44,
    marginTop: 4,
  },
  lookupButtonText: {
    fontSize: 13,
  },
  previewSection: {
    gap: 8,
  },
  previewHeading: {
    fontSize: 11,
    letterSpacing: 0.8,
  },
  statusText: {
    fontSize: 13,
    textAlign: 'center',
  },
  bottomActions: {
    gap: 12,
    marginTop: 4,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderWidth: 1,
    minHeight: 48,
  },
  primaryButtonText: {
    fontSize: 16,
  },
  removeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderWidth: 1,
    minHeight: 48,
  },
  removeButtonText: {
    fontSize: 14,
  },
  buttonIcon: {
    marginRight: 6,
  },
});
