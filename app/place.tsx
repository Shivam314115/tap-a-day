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
import { MapPreview } from '@/src/components';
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

  // Load existing memory or place item on mount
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

  // Auto-detect current place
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

  // Lookup coordinates for typed text (optional helper)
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

  // Save place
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

      // Save/update place memory item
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

  // Remove place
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
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
    >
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
          <Ionicons
            name="arrow-back"
            size={24}
            color={theme.colors.onSurface}
          />
        </Pressable>

        <View style={styles.headerTitleContainer}>
          <Text
            style={[
              styles.headerTitle,
              { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
            ]}
          >
            {hasExistingPlace ? 'Edit Place' : 'Add Place'}
          </Text>
          <Text
            style={[
              styles.headerSubtitle,
              {
                color: theme.colors.onSurfaceMuted,
                fontFamily: 'Inter_400Regular',
              },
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
        {/* Locked Banner */}
        {isLocked && (
          <View
            style={[
              styles.lockedBanner,
              {
                backgroundColor: theme.colors.surfaceVariant,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.md,
              },
            ]}
          >
            <Ionicons name="lock-closed" size={18} color={theme.colors.onSurfaceMuted} />
            <Text
              style={[
                styles.lockedText,
                { color: theme.colors.onSurfaceMuted, fontFamily: 'Inter_400Regular' },
              ]}
            >
              Memories older than 30 days are locked and cannot be edited.
            </Text>
          </View>
        )}

        {/* Auto-detect card */}
        <View
          style={[
            styles.sectionCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.md,
            },
          ]}
        >
          <Text
            style={[
              styles.cardTitle,
              {
                color: theme.colors.onSurface,
                fontFamily: 'Inter_600SemiBold',
              },
            ]}
          >
            Auto-Detect
          </Text>
          <Text
            style={[
              styles.cardSubtitle,
              {
                color: theme.colors.onSurfaceMuted,
                fontFamily: 'Inter_400Regular',
              },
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
                backgroundColor: theme.colors.surfaceVariant,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.full,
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
                {
                  color: theme.colors.onSurface,
                  fontFamily: 'Inter_600SemiBold',
                },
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
                  {
                    color: theme.colors.onSurfaceMuted,
                    fontFamily: 'Inter_400Regular',
                  },
                ]}
              >
                Location permission not granted. You can still type any place name below.
              </Text>
            </View>
          )}
        </View>

        {/* Manual entry card */}
        <View
          style={[
            styles.sectionCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.md,
            },
          ]}
        >
          <Text
            style={[
              styles.cardTitle,
              {
                color: theme.colors.onSurface,
                fontFamily: 'Inter_600SemiBold',
              },
            ]}
          >
            Place Name
          </Text>
          <Text
            style={[
              styles.cardSubtitle,
              {
                color: theme.colors.onSurfaceMuted,
                fontFamily: 'Inter_400Regular',
              },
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
              color={theme.colors.onSurfaceMuted}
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
                if (coords) setCoords(null); // Reset coords if user retypes
              }}
              style={[
                styles.textInput,
                {
                  color: theme.colors.onSurface,
                  fontFamily: 'Inter_400Regular',
                },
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
                        : theme.colors.surfaceVariant,
                    borderColor: theme.colors.outline,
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
                      fontFamily: 'Inter_500Medium',
                    },
                  ]}
                >
                  {suggestion}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* Optional pin-on-map button */}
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
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.full,
                  opacity: isLookingUp ? 0.6 : pressed ? 0.8 : 1,
                },
              ]}
            >
              {isLookingUp ? (
                <ActivityIndicator size="small" color={theme.colors.primary} />
              ) : (
                <Ionicons
                  name="search-outline"
                  size={16}
                  color={theme.colors.primary}
                  style={styles.buttonIcon}
                />
              )}
              <Text
                style={[
                  styles.lookupButtonText,
                  {
                    color: theme.colors.primary,
                    fontFamily: 'Inter_500Medium',
                  },
                ]}
              >
                {isLookingUp ? 'Searching coordinates...' : 'Pin on Map'}
              </Text>
            </Pressable>
          )}
        </View>

        {/* Map Preview section */}
        {placeName.trim().length > 0 && (
          <View style={styles.previewSection}>
            <Text
              style={[
                styles.previewHeading,
                {
                  color: theme.colors.onSurface,
                  fontFamily: 'Lora_600SemiBold',
                },
              ]}
            >
              Preview
            </Text>
            <MapPreview
              placeName={placeName.trim()}
              latitude={coords?.lat}
              longitude={coords?.lng}
            />
          </View>
        )}

        {/* Status / feedback message */}
        {statusMessage && (
          <Text
            style={[
              styles.statusText,
              {
                color: theme.colors.onSurfaceMuted,
                fontFamily: 'Inter_400Regular',
              },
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
              {
                backgroundColor: theme.colors.primary,
                borderRadius: theme.radii.full,
                opacity: !placeName.trim() || isSaving || isLocked ? 0.5 : pressed ? 0.85 : 1,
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
                {
                  color: theme.colors.onPrimary,
                  fontFamily: 'Inter_600SemiBold',
                },
              ]}
            >
              {isSaving ? 'Saving...' : 'Save Place'}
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
                styles.secondaryButton,
                {
                  borderColor: theme.colors.danger,
                  borderRadius: theme.radii.full,
                  opacity: isSaving ? 0.5 : pressed ? 0.8 : 1,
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
                  styles.secondaryButtonText,
                  {
                    color: theme.colors.danger,
                    fontFamily: 'Inter_600SemiBold',
                  },
                ]}
              >
                Remove Place
              </Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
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
    paddingHorizontal: 16,
    paddingVertical: 12,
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
    fontSize: 18,
  },
  headerSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  headerSpacer: {
    width: 44,
  },
  scrollContent: {
    padding: 16,
    gap: 16,
  },
  sectionCard: {
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  cardTitle: {
    fontSize: 16,
  },
  cardSubtitle: {
    fontSize: 13,
    marginBottom: 4,
  },
  lockedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderWidth: 1,
    marginBottom: 16,
    gap: 10,
  },
  lockedText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  autoDetectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    borderWidth: 1,
    paddingHorizontal: 16,
  },
  autoDetectButtonText: {
    fontSize: 15,
  },
  buttonIcon: {
    marginRight: 8,
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    padding: 10,
    marginTop: 4,
  },
  noticeIcon: {
    marginRight: 8,
  },
  noticeText: {
    fontSize: 12,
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
    paddingVertical: 8,
  },
  clearButton: {
    padding: 4,
  },
  suggestionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  suggestionChip: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestionText: {
    fontSize: 13,
  },
  lookupButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    minHeight: 38,
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    marginTop: 4,
  },
  lookupButtonText: {
    fontSize: 13,
  },
  previewSection: {
    gap: 8,
  },
  previewHeading: {
    fontSize: 16,
  },
  statusText: {
    fontSize: 13,
    textAlign: 'center',
    marginVertical: 4,
  },
  bottomActions: {
    marginTop: 8,
    gap: 12,
    paddingBottom: 24,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 20,
  },
  primaryButtonText: {
    fontSize: 16,
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    borderWidth: 1,
    paddingHorizontal: 20,
  },
  secondaryButtonText: {
    fontSize: 15,
  },
});
