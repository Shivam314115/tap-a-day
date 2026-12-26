import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/src/theme';
import { useReducedMotion } from '@/src/animation';
import {
  NotebookBackground,
  PaperDivider,
  PaperSurface,
  QrCodeSvg,
} from '@/src/components';
import { isFeatureEnabled } from '@/src/config/features';
import { imagePicker } from '@/src/platform/imagePicker';
import { haptics } from '@/src/platform/haptics';
import {
  createSharedTripGroup,
  createSharedTripMagazine,
  fetchRemoteGroupRoster,
  getInviteUriForExistingGroup,
  joinSharedTripFromInvite,
  leaveSharedTripGroup,
  listMembersForGroup,
  listSharedTripGroups,
  listTransfersForGroup,
  LocalSharedGroup,
  LocalSharedMember,
  LocalSharedTransfer,
  syncSharedTripPendingItems,
  uploadPhotoToSharedTrip,
} from '@/src/features/sharedTrips/sharedTripsService';

export default function SharedTripsScreen() {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const router = useRouter();
  const { invite } = useLocalSearchParams<{ invite?: string }>();
  const featureEnabled = isFeatureEnabled('sharedTripCapsules');

  const [groups, setGroups] = useState<LocalSharedGroup[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [members, setMembers] = useState<LocalSharedMember[]>([]);
  const [transfers, setTransfers] = useState<LocalSharedTransfer[]>([]);
  const [activeInviteUri, setActiveInviteUri] = useState<string | null>(null);

  const [tripName, setTripName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [joinLinkInput, setJoinLinkInput] = useState(() =>
    typeof invite === 'string' ? invite.trim() : '',
  );
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const loadGroupDetails = useCallback(async (groupId: string) => {
    const [m, t, inv] = await Promise.all([
      listMembersForGroup(groupId),
      listTransfersForGroup(groupId),
      getInviteUriForExistingGroup(groupId),
    ]);
    setMembers(m);
    setTransfers(t);
    setActiveInviteUri(inv);
    // Refresh live member roster in background without blocking local display
    void fetchRemoteGroupRoster(groupId).then((remoteMembers) => {
      if (remoteMembers.length > 0) setMembers(remoteMembers);
    });
  }, []);

  const refreshGroups = useCallback(async () => {
    if (!featureEnabled) return;
    const all = await listSharedTripGroups();
    setGroups(all);
    const activeId =
      selectedGroupId && all.some((g) => g.id === selectedGroupId)
        ? selectedGroupId
        : all[0]?.id ?? null;
    setSelectedGroupId(activeId);
    if (activeId) {
      await loadGroupDetails(activeId);
    } else {
      setMembers([]);
      setTransfers([]);
      setActiveInviteUri(null);
    }
  }, [featureEnabled, loadGroupDetails, selectedGroupId]);

  useFocusEffect(
    useCallback(() => {
      void refreshGroups();
    }, [refreshGroups]),
  );

  const selectedGroup = groups.find((g) => g.id === selectedGroupId) ?? null;

  const handleCreateGroup = async () => {
    if (!tripName.trim() || busyLabel) return;
    haptics.selection();
    setBusyLabel('Creating encrypted trip...');
    setStatusNote(null);
    try {
      const created = await createSharedTripGroup({
        name: tripName.trim(),
        displayName: displayName.trim() || undefined,
      });
      setTripName('');
      setSelectedGroupId(created.group.id);
      setActiveInviteUri(created.inviteUri);
      await refreshGroups();
      await loadGroupDetails(created.group.id);
      setStatusNote('E2EE trip created. Share the QR code cleanly with your group.');
    } catch (err: any) {
      Alert.alert('Shared Trip', err?.message || 'Could not create shared trip.');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleJoinGroup = async () => {
    if (!joinLinkInput.trim() || busyLabel) return;
    haptics.selection();
    setBusyLabel('Joining & syncing E2EE trip...');
    setStatusNote(null);
    try {
      const joined = await joinSharedTripFromInvite({
        inviteUri: joinLinkInput.trim(),
        displayName: displayName.trim() || undefined,
      });
      setJoinLinkInput('');
      setSelectedGroupId(joined.group.id);
      await refreshGroups();
      await loadGroupDetails(joined.group.id);
      setStatusNote(
        `Joined "${joined.group.name}" (${joined.syncedCount} shared photos synced).`,
      );
    } catch (err: any) {
      Alert.alert('Join Trip', err?.message || 'Could not join shared trip.');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleAddPhoto = async () => {
    if (!selectedGroup || busyLabel) return;
    const ok = await imagePicker.requestMediaLibraryPermissionsAsync();
    if (!ok) {
      Alert.alert('Permission Needed', 'Please allow photo library access to share a trip photo.');
      return;
    }
    const picked = await imagePicker.launchImageLibraryAsync();
    if (!picked?.uri) return;

    haptics.selection();
    setBusyLabel('Encrypting & uploading photo...');
    setStatusNote(null);
    try {
      await uploadPhotoToSharedTrip({
        groupId: selectedGroup.id,
        localMediaUri: picked.uri,
      });
      await loadGroupDetails(selectedGroup.id);
      setStatusNote('Photo encrypted on-device and uploaded to ephemeral relay.');
    } catch (err: any) {
      Alert.alert('Upload Photo', err?.message || 'Could not upload encrypted photo.');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleSync = async () => {
    if (!selectedGroup || busyLabel) return;
    haptics.selection();
    setBusyLabel('Syncing encrypted relay...');
    setStatusNote(null);
    try {
      const res = await syncSharedTripPendingItems(selectedGroup.id);
      await loadGroupDetails(selectedGroup.id);
      setStatusNote(
        res.downloaded > 0
          ? `Decrypted ${res.downloaded} new photo(s) and acknowledged receipt.`
          : 'Trip is up to date.',
      );
    } catch (err: any) {
      Alert.alert('Sync Trip', err?.message || 'Could not sync relay items.');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleCreateTripMagazine = async () => {
    if (!selectedGroup || busyLabel) return;
    haptics.selection();
    setBusyLabel('Creating Shared Trip Magazine...');
    setStatusNote(null);
    try {
      const res = await createSharedTripMagazine(selectedGroup.id, {
        onStage: (stage) => {
          setBusyLabel(
            stage === 'preparing'
              ? 'Preparing shared trip photos...'
              : stage === 'designing'
                ? 'Designing shared trip magazine...'
                : 'Rendering trip PDF...',
          );
        },
      });
      setStatusNote(`Shared Trip Magazine ready (${res.photoCount} photos).`);
    } catch (err: any) {
      Alert.alert('Trip Magazine', err?.message || 'Could not create Shared Trip Magazine.');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleLeaveGroup = () => {
    if (!selectedGroup || busyLabel) return;
    Alert.alert(
      'Leave Shared Trip',
      `Remove "${selectedGroup.name}" and delete its encryption key from this device?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Leave Trip',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              await leaveSharedTripGroup(selectedGroup.id);
              setSelectedGroupId(null);
              await refreshGroups();
              setStatusNote(`Left "${selectedGroup.name}".`);
            })();
          },
        },
      ],
    );
  };

  const handleShareInvite = async () => {
    if (!activeInviteUri) return;
    await Share.share({
      message: `Join my Tap a Day Shared Trip Capsule (E2EE key embedded in link): ${activeInviteUri}`,
    });
  };

  if (!featureEnabled) {
    return (
      <NotebookBackground variant="plainPaper">
        <SafeAreaView style={styles.safeArea}>
          <View style={[styles.header, { borderBottomColor: theme.colors.outline }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={() => router.back()}
              style={styles.backBtn}
            >
              <Ionicons name="arrow-back" size={22} color={theme.colors.onSurface} />
            </Pressable>
            <Text
              style={[
                styles.headerTitle,
                { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
              ]}
            >
              Shared Trip Capsules
            </Text>
            <View style={styles.backBtn} />
          </View>
          <View style={styles.disabledContainer}>
            <PaperSurface style={styles.card}>
              <Text
                style={{
                  color: theme.colors.onSurface,
                  fontFamily: theme.fonts.uiBold,
                  fontSize: 16,
                }}
              >
                Shared Trip Capsules unavailable
              </Text>
              <Text
                style={{
                  color: theme.colors.onSurfaceMuted,
                  fontFamily: theme.fonts.ui,
                  fontSize: 13,
                  lineHeight: 19,
                }}
              >
                This experimental multiplayer feature is disabled in your current build.
              </Text>
            </PaperSurface>
          </View>
        </SafeAreaView>
      </NotebookBackground>
    );
  }

  return (
    <NotebookBackground variant="plainPaper">
      <SafeAreaView style={styles.safeArea}>
        <View style={[styles.header, { borderBottomColor: theme.colors.outline }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            style={styles.backBtn}
          >
            <Ionicons name="arrow-back" size={22} color={theme.colors.onSurface} />
          </Pressable>
          <Text
            style={[
              styles.headerTitle,
              { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
            ]}
          >
            Shared Trip Capsules
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Configure relay server"
            onPress={() => router.push('/settings-advanced' as any)}
            style={styles.backBtn}
          >
            <Ionicons name="settings-outline" size={20} color={theme.colors.onSurface} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <PaperSurface style={styles.card}>
            <Text
              style={{
                color: theme.colors.onSurface,
                fontFamily: theme.fonts.uiBold,
                fontSize: 15,
              }}
            >
              Zero-Knowledge E2EE Trip Sharing
            </Text>
            <Text
              style={{
                color: theme.colors.onSurfaceMuted,
                fontFamily: theme.fonts.ui,
                fontSize: 12,
                lineHeight: 18,
              }}
            >
              Photos are encrypted on-device with AES-256-GCM before upload. Group keys travel only inside your QR code and are auto-deleted from the relay once synced.
            </Text>

            <TextInput
              accessibilityLabel="Your display name"
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="Your name (optional, e.g. Shivam)"
              placeholderTextColor={theme.colors.onSurfaceMuted}
              style={[
                styles.input,
                {
                  color: theme.colors.onSurface,
                  borderColor: theme.colors.outline,
                  backgroundColor: theme.colors.background,
                  borderRadius: theme.radii.sm,
                  fontFamily: theme.fonts.ui,
                },
              ]}
            />
          </PaperSurface>

          {busyLabel && (
            <PaperSurface style={styles.busyRow}>
              <ActivityIndicator
                size="small"
                color={theme.colors.primary}
                animating={!reducedMotion}
              />
              <Text
                style={{
                  color: theme.colors.primary,
                  fontFamily: theme.fonts.uiSemiBold,
                  fontSize: 13,
                  flex: 1,
                }}
              >
                {busyLabel}
              </Text>
            </PaperSurface>
          )}

          {statusNote && (
            <PaperSurface style={styles.card}>
              <Text
                style={{
                  color: theme.colors.primary,
                  fontFamily: theme.fonts.uiMedium,
                  fontSize: 13,
                }}
              >
                {statusNote}
              </Text>
            </PaperSurface>
          )}

          {/* Create Trip */}
          <PaperSurface style={styles.card}>
            <Text
              style={{
                color: theme.colors.onSurface,
                fontFamily: theme.fonts.uiBold,
                fontSize: 15,
              }}
            >
              Start a Trip Capsule
            </Text>
            <View style={styles.rowGap}>
              <TextInput
                accessibilityLabel="Shared trip name"
                value={tripName}
                onChangeText={setTripName}
                placeholder="Trip name (e.g. Goa Weekend)"
                placeholderTextColor={theme.colors.onSurfaceMuted}
                style={[
                  styles.input,
                  {
                    flex: 1,
                    color: theme.colors.onSurface,
                    borderColor: theme.colors.outline,
                    backgroundColor: theme.colors.background,
                    borderRadius: theme.radii.sm,
                    fontFamily: theme.fonts.ui,
                  },
                ]}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Create Shared Trip"
                disabled={!tripName.trim() || Boolean(busyLabel)}
                onPress={() => void handleCreateGroup()}
                style={[
                  styles.primaryBtn,
                  {
                    backgroundColor: theme.colors.primary,
                    borderRadius: theme.radii.sm,
                    opacity: !tripName.trim() || busyLabel ? 0.5 : 1,
                  },
                ]}
              >
                <Text
                  style={{
                    color: theme.colors.onPrimary,
                    fontFamily: theme.fonts.uiBold,
                    fontSize: 13,
                  }}
                >
                  Create
                </Text>
              </Pressable>
            </View>

            <PaperDivider />

            <Text
              style={{
                color: theme.colors.onSurface,
                fontFamily: theme.fonts.uiBold,
                fontSize: 14,
              }}
            >
              Join via QR / Invite Link
            </Text>
            <View style={styles.rowGap}>
              <TextInput
                accessibilityLabel="Trip invite link"
                value={joinLinkInput}
                onChangeText={setJoinLinkInput}
                placeholder="Paste tapaday://trip?...#k=... link"
                placeholderTextColor={theme.colors.onSurfaceMuted}
                autoCapitalize="none"
                autoCorrect={false}
                style={[
                  styles.input,
                  {
                    flex: 1,
                    color: theme.colors.onSurface,
                    borderColor: theme.colors.outline,
                    backgroundColor: theme.colors.background,
                    borderRadius: theme.radii.sm,
                    fontFamily: theme.fonts.ui,
                  },
                ]}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Join Shared Trip"
                disabled={!joinLinkInput.trim() || Boolean(busyLabel)}
                onPress={() => void handleJoinGroup()}
                style={[
                  styles.primaryBtn,
                  {
                    backgroundColor: theme.colors.primary,
                    borderRadius: theme.radii.sm,
                    opacity: !joinLinkInput.trim() || busyLabel ? 0.5 : 1,
                  },
                ]}
              >
                <Text
                  style={{
                    color: theme.colors.onPrimary,
                    fontFamily: theme.fonts.uiBold,
                    fontSize: 13,
                  }}
                >
                  Join
                </Text>
              </Pressable>
            </View>
          </PaperSurface>

          {/* Group Selector Pills */}
          {groups.length > 0 && (
            <View style={styles.groupChipsRow}>
              {groups.map((g) => {
                const active = g.id === selectedGroupId;
                return (
                  <Pressable
                    key={g.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Select trip ${g.name}`}
                    onPress={() => {
                      setSelectedGroupId(g.id);
                      void loadGroupDetails(g.id);
                    }}
                    style={[
                      styles.groupChip,
                      {
                        backgroundColor: active ? theme.colors.primary : theme.colors.surface,
                        borderColor: active ? theme.colors.primary : theme.colors.outline,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? theme.colors.onPrimary : theme.colors.onSurface,
                        fontFamily: theme.fonts.uiSemiBold,
                        fontSize: 12,
                      }}
                    >
                      {g.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          {/* Selected Trip Workspace */}
          {selectedGroup && (
            <PaperSurface style={styles.card}>
              <View style={styles.tripTitleRow}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text
                    style={{
                      color: theme.colors.onSurface,
                      fontFamily: theme.fonts.uiBold,
                      fontSize: 17,
                    }}
                  >
                    {selectedGroup.name}
                  </Text>
                  <Text
                    style={{
                      color: theme.colors.onSurfaceMuted,
                      fontFamily: theme.fonts.ui,
                      fontSize: 12,
                    }}
                  >
                    {members.length} member(s) · {transfers.length} encrypted photo(s) · Exp{' '}
                    {selectedGroup.expires_at.slice(0, 10)}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Leave trip ${selectedGroup.name}`}
                  onPress={handleLeaveGroup}
                  style={styles.leaveIconBtn}
                >
                  <Ionicons name="trash-outline" size={18} color={theme.colors.onSurfaceMuted} />
                </Pressable>
              </View>

              {members.length > 0 && (
                <View style={styles.memberRow}>
                  {members.map((m) => (
                    <View
                      key={m.member_id}
                      style={[
                        styles.memberBadge,
                        {
                          backgroundColor: theme.colors.background,
                          borderColor: theme.colors.outline,
                          borderRadius: theme.radii.full,
                        },
                      ]}
                    >
                      <Ionicons name="person-outline" size={12} color={theme.colors.primary} />
                      <Text
                        style={{
                          color: theme.colors.onSurface,
                          fontFamily: theme.fonts.uiMedium,
                          fontSize: 11,
                        }}
                      >
                        {m.display_name}
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              {activeInviteUri && (
                <View style={styles.qrBlock}>
                  <QrCodeSvg
                    value={activeInviteUri}
                    size={172}
                    accessibilityLabel={`QR invite for ${selectedGroup.name}`}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Share trip invite QR link"
                    onPress={() => void handleShareInvite()}
                    style={[
                      styles.secondaryBtn,
                      { borderColor: theme.colors.outline, borderRadius: theme.radii.sm },
                    ]}
                  >
                    <Ionicons name="share-outline" size={16} color={theme.colors.primary} />
                    <Text
                      style={{
                        color: theme.colors.primary,
                        fontFamily: theme.fonts.uiSemiBold,
                        fontSize: 13,
                      }}
                    >
                      Share Invite Link
                    </Text>
                  </Pressable>
                </View>
              )}

              <View style={styles.actionGrid}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add photo to shared trip"
                  disabled={Boolean(busyLabel)}
                  onPress={() => void handleAddPhoto()}
                  style={[
                    styles.secondaryBtn,
                    {
                      flex: 1,
                      borderColor: theme.colors.outline,
                      borderRadius: theme.radii.sm,
                    },
                  ]}
                >
                  <Ionicons name="image-outline" size={17} color={theme.colors.primary} />
                  <Text
                    style={{
                      color: theme.colors.onSurface,
                      fontFamily: theme.fonts.uiSemiBold,
                      fontSize: 13,
                    }}
                  >
                    Add Photo
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Sync shared trip photos"
                  disabled={Boolean(busyLabel)}
                  onPress={() => void handleSync()}
                  style={[
                    styles.secondaryBtn,
                    {
                      flex: 1,
                      borderColor: theme.colors.outline,
                      borderRadius: theme.radii.sm,
                    },
                  ]}
                >
                  <Ionicons name="sync-outline" size={17} color={theme.colors.primary} />
                  <Text
                    style={{
                      color: theme.colors.onSurface,
                      fontFamily: theme.fonts.uiSemiBold,
                      fontSize: 13,
                    }}
                  >
                    Sync Now
                  </Text>
                </Pressable>
              </View>

              {transfers.length === 0 ? (
                <Text
                  style={{
                    color: theme.colors.onSurfaceMuted,
                    fontFamily: theme.fonts.ui,
                    fontSize: 12,
                    fontStyle: 'italic',
                    textAlign: 'center',
                    paddingVertical: 6,
                  }}
                >
                  No shared photos yet. Add photos from your camera roll or tap Sync Now when friends upload.
                </Text>
              ) : (
                <View style={styles.thumbGrid}>
                  {transfers
                    .filter((t) => Boolean(t.local_media_uri))
                    .map((t) => (
                      <Image
                        key={t.transfer_id}
                        source={{ uri: t.local_media_uri! }}
                        style={[
                          styles.thumbImg,
                          { borderColor: theme.colors.outline, borderRadius: theme.radii.sm },
                        ]}
                      />
                    ))}
                </View>
              )}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Create Shared Trip Magazine"
                disabled={Boolean(busyLabel)}
                onPress={() => void handleCreateTripMagazine()}
                style={[
                  styles.primaryBtn,
                  {
                    backgroundColor: theme.colors.primary,
                    borderRadius: theme.radii.sm,
                    opacity: busyLabel ? 0.55 : 1,
                  },
                ]}
              >
                <Text
                  style={{
                    color: theme.colors.onPrimary,
                    fontFamily: theme.fonts.uiBold,
                    fontSize: 14,
                  }}
                >
                  Create Shared Trip Magazine
                </Text>
              </Pressable>
            </PaperSurface>
          )}
        </ScrollView>
      </SafeAreaView>
    </NotebookBackground>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: {
    minHeight: 56,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 17 },
  disabledContainer: { padding: 16 },
  scrollContent: { padding: 16, gap: 14, paddingBottom: 40 },
  card: { padding: 16, gap: 12 },
  busyRow: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowGap: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: { minHeight: 44, borderWidth: 1, paddingHorizontal: 12, fontSize: 13 },
  primaryBtn: { minHeight: 44, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  secondaryBtn: {
    minHeight: 44,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  groupChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tripTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  leaveIconBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  memberBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  groupChip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: 999,
    justifyContent: 'center',
  },
  qrBlock: { gap: 10, alignItems: 'center', paddingVertical: 6 },
  actionGrid: { flexDirection: 'row', gap: 10 },
  thumbGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thumbImg: { width: 88, height: 88, borderWidth: 1 },
});
