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
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/src/theme';
import { useReducedMotion } from '@/src/animation';
import {
  NotebookBackground,
  PaperDivider,
  PaperSurface,
  PaywallGate,
  QrCodeSvg,
} from '@/src/components';
import { isFeatureEnabled } from '@/src/config/features';
import { imagePicker } from '@/src/platform/imagePicker';
import { haptics } from '@/src/platform/haptics';
import {
  listSharedTripGroups,
  LocalSharedGroup,
} from '@/src/features/sharedTrips/sharedTripsService';
import {
  deleteAllFaceMatchData,
  enrollSelfAndBuildFaceQr,
  FACE_MATCH_CONSENT_COPY,
  FaceMatchPhotoHit,
  getStoredFaceMatchResults,
  grantFaceMatchConsent,
  hasFaceMatchConsent,
  importFriendFaceQr,
  listFaceContacts,
  LocalFaceContact,
  scanPhotosForFaceContacts,
  sendMatchedPhotosToTrip,
} from '@/src/features/faceMatch/faceMatchService';

export default function FaceMatchScreen() {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const router = useRouter();
  const featureEnabled = isFeatureEnabled('onDeviceFaceMatch');

  const [consented, setConsented] = useState(false);
  const [contacts, setContacts] = useState<LocalFaceContact[]>([]);
  const [hits, setHits] = useState<FaceMatchPhotoHit[]>([]);
  const [selectedUris, setSelectedUris] = useState<Set<string>>(new Set());
  const [tripGroups, setTripGroups] = useState<LocalSharedGroup[]>([]);
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);

  const [myName, setMyName] = useState('');
  const [myFaceQrUri, setMyFaceQrUri] = useState<string | null>(null);
  const [friendQrInput, setFriendQrInput] = useState('');
  const [startDateFilter, setStartDateFilter] = useState('');
  const [endDateFilter, setEndDateFilter] = useState('');
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!featureEnabled) return;
    const [okConsent, contactList, storedHits, groups] = await Promise.all([
      hasFaceMatchConsent(),
      listFaceContacts(),
      getStoredFaceMatchResults(),
      listSharedTripGroups().catch(() => [] as LocalSharedGroup[]),
    ]);
    setConsented(okConsent);
    setContacts(contactList);
    setHits(storedHits);
    setTripGroups(groups);
    if (groups.length > 0 && !selectedTripId) {
      setSelectedTripId(groups[0].id);
    }
  }, [featureEnabled, selectedTripId]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData]),
  );

  const handleAcceptConsent = async () => {
    haptics.selection();
    await grantFaceMatchConsent();
    await loadData();
  };

  const handleGenerateMyFaceQr = async () => {
    if (busyLabel) return;
    const ok = await imagePicker.requestMediaLibraryPermissionsAsync();
    if (!ok) {
      Alert.alert('Permission Needed', 'Please allow photo library access to pick one selfie.');
      return;
    }
    const picked = await imagePicker.launchImageLibraryAsync();
    if (!picked?.uri) return;

    setBusyLabel('Extracting local face embedding...');
    setStatusNote(null);
    try {
      const res = await enrollSelfAndBuildFaceQr({
        displayName: myName.trim() || 'Me',
        selfieUri: picked.uri,
      });
      setMyFaceQrUri(res.qrUri);
      setStatusNote('Face-ID QR generated strictly on-device.');
    } catch (err: any) {
      Alert.alert('Face-ID QR', err?.message || 'Could not generate Face-ID QR.');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleImportFriendQr = async () => {
    if (!friendQrInput.trim() || busyLabel) return;
    setBusyLabel('Saving friend Face-ID locally...');
    setStatusNote(null);
    try {
      const saved = await importFriendFaceQr(friendQrInput.trim());
      setFriendQrInput('');
      await loadData();
      setStatusNote(`Saved "${saved.display_name}" locally on this device.`);
    } catch (err: any) {
      Alert.alert('Import Face-ID', err?.message || 'Could not import Face-ID QR.');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleScanPhotos = async () => {
    if (busyLabel) return;
    haptics.selection();
    setBusyLabel('Matching local photos on-device...');
    setStatusNote(null);
    try {
      const found = await scanPhotosForFaceContacts({
        startDate: startDateFilter.trim() || undefined,
        endDate: endDateFilter.trim() || undefined,
      });
      setHits(found);
      setSelectedUris(new Set(found.map((f) => f.mediaUri)));
      setStatusNote(
        found.length > 0
          ? `Found ${found.length} matching photo(s). Review before sending.`
          : 'No matching photos found in your selected range.',
      );
    } catch (err: any) {
      Alert.alert('Face Scan', err?.message || 'Could not scan local photos.');
    } finally {
      setBusyLabel(null);
    }
  };

  const toggleSelectUri = (uri: string) => {
    setSelectedUris((prev) => {
      const next = new Set(prev);
      if (next.has(uri)) next.delete(uri);
      else next.add(uri);
      return next;
    });
  };

  const handleSendSelected = async () => {
    if (!selectedTripId) {
      Alert.alert(
        'Select Shared Trip',
        'Join or create a Shared Trip Capsule first to send via ephemeral relay.',
      );
      return;
    }
    if (selectedUris.size === 0 || busyLabel) return;

    setBusyLabel('Encrypting & sending via ephemeral relay...');
    setStatusNote(null);
    try {
      const res = await sendMatchedPhotosToTrip({
        groupId: selectedTripId,
        mediaUris: [...selectedUris],
      });
      setStatusNote(`Sent ${res.uploadedCount} encrypted photo(s) via ephemeral relay.`);
    } catch (err: any) {
      Alert.alert('Ephemeral Relay Send', err?.message || 'Could not upload selected photos.');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleDeleteAll = async () => {
    haptics.selection();
    await deleteAllFaceMatchData();
    setMyFaceQrUri(null);
    setHits([]);
    setSelectedUris(new Set());
    await loadData();
    setStatusNote('All face embeddings and local match results deleted.');
  };

  const hitsByContact = hits.reduce<Record<string, FaceMatchPhotoHit[]>>((acc, hit) => {
    const bucket = acc[hit.contactName] || [];
    bucket.push(hit);
    acc[hit.contactName] = bucket;
    return acc;
  }, {});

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
              Face Matching
            </Text>
            <View style={styles.backBtn} />
          </View>
          <View style={{ padding: 16 }}>
            <PaperSurface style={styles.card}>
              <Text
                style={{
                  color: theme.colors.onSurface,
                  fontFamily: theme.fonts.uiBold,
                  fontSize: 16,
                }}
              >
                On-Device Face Matching unavailable
              </Text>
              <Text
                style={{
                  color: theme.colors.onSurfaceMuted,
                  fontFamily: theme.fonts.ui,
                  fontSize: 13,
                  lineHeight: 19,
                }}
              >
                This opt-in v2 feature is disabled in your current build.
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
            On-Device Face Match
          </Text>
          <View style={styles.backBtn} />
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <PaywallGate feature="onDeviceFaceMatch">
            {!consented ? (
              <PaperSurface style={styles.card}>
                <Text
                  style={{
                    color: theme.colors.onSurface,
                    fontFamily: theme.fonts.uiBold,
                    fontSize: 16,
                  }}
                >
                  Private On-Device Consent
                </Text>
                <Text
                  style={{
                    color: theme.colors.onSurface,
                    fontFamily: theme.fonts.ui,
                    fontSize: 13,
                    lineHeight: 20,
                  }}
                >
                  {FACE_MATCH_CONSENT_COPY}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Accept privacy notice and enable face matching"
                  onPress={() => void handleAcceptConsent()}
                  style={[
                    styles.primaryBtn,
                    { backgroundColor: theme.colors.primary, borderRadius: theme.radii.sm },
                  ]}
                >
                  <Text
                    style={{
                      color: theme.colors.onPrimary,
                      fontFamily: theme.fonts.uiBold,
                      fontSize: 14,
                    }}
                  >
                    Enable On-Device Face Matching
                  </Text>
                </Pressable>
              </PaperSurface>
            ) : (
              <>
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

                {/* Generate Self Face-ID QR */}
                <PaperSurface style={styles.card}>
                  <Text
                    style={{
                      color: theme.colors.onSurface,
                      fontFamily: theme.fonts.uiBold,
                      fontSize: 15,
                    }}
                  >
                    1. Your Temporary Face-ID QR
                  </Text>
                  <Text
                    style={{
                      color: theme.colors.onSurfaceMuted,
                      fontFamily: theme.fonts.ui,
                      fontSize: 12,
                      lineHeight: 18,
                    }}
                  >
                    {FACE_MATCH_CONSENT_COPY}
                  </Text>
                  <TextInput
                    accessibilityLabel="Your Face-ID display name"
                    value={myName}
                    onChangeText={setMyName}
                    placeholder="Display name (e.g. Shivam)"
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
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Pick selfie and generate Face-ID QR"
                    disabled={Boolean(busyLabel)}
                    onPress={() => void handleGenerateMyFaceQr()}
                    style={[
                      styles.secondaryBtn,
                      { borderColor: theme.colors.primary, borderRadius: theme.radii.sm },
                    ]}
                  >
                    <Ionicons name="person-circle-outline" size={18} color={theme.colors.primary} />
                    <Text
                      style={{
                        color: theme.colors.primary,
                        fontFamily: theme.fonts.uiSemiBold,
                        fontSize: 13,
                      }}
                    >
                      Generate Face-ID QR from Selfie
                    </Text>
                  </Pressable>

                  {myFaceQrUri && (
                    <View style={styles.qrBlock}>
                      <QrCodeSvg
                        value={myFaceQrUri}
                        size={168}
                        accessibilityLabel="Your Face-ID QR code"
                      />
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Share Face-ID QR code"
                        onPress={() => void Share.share({ message: myFaceQrUri })}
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
                          Share Face-ID Link
                        </Text>
                      </Pressable>
                    </View>
                  )}
                </PaperSurface>

                {/* Save Friend Face-ID QR */}
                <PaperSurface style={styles.card}>
                  <Text
                    style={{
                      color: theme.colors.onSurface,
                      fontFamily: theme.fonts.uiBold,
                      fontSize: 15,
                    }}
                  >
                    2. Add Friend&apos;s Face-ID ({contacts.length} saved locally)
                  </Text>
                  <View style={styles.rowGap}>
                    <TextInput
                      accessibilityLabel="Friend Face-ID QR link"
                      value={friendQrInput}
                      onChangeText={setFriendQrInput}
                      placeholder="Paste tapaday://face?n=...&v=[...]"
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
                      accessibilityLabel="Save friend Face-ID"
                      disabled={!friendQrInput.trim() || Boolean(busyLabel)}
                      onPress={() => void handleImportFriendQr()}
                      style={[
                        styles.primaryBtn,
                        {
                          backgroundColor: theme.colors.primary,
                          borderRadius: theme.radii.sm,
                          opacity: !friendQrInput.trim() || busyLabel ? 0.5 : 1,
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
                        Save
                      </Text>
                    </Pressable>
                  </View>
                </PaperSurface>

                {/* Trigger Scan & Review Tray */}
                <PaperSurface style={styles.card}>
                  <Text
                    style={{
                      color: theme.colors.onSurface,
                      fontFamily: theme.fonts.uiBold,
                      fontSize: 15,
                    }}
                  >
                    3. Scan & Review Matched Photos
                  </Text>
                  <View style={styles.rowGap}>
                    <TextInput
                      accessibilityLabel="Scan start date filter"
                      value={startDateFilter}
                      onChangeText={setStartDateFilter}
                      placeholder="From YYYY-MM-DD"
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
                    <TextInput
                      accessibilityLabel="Scan end date filter"
                      value={endDateFilter}
                      onChangeText={setEndDateFilter}
                      placeholder="To YYYY-MM-DD"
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
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Scan local photos for friends"
                    disabled={Boolean(busyLabel) || contacts.length === 0}
                    onPress={() => void handleScanPhotos()}
                    style={[
                      styles.primaryBtn,
                      {
                        backgroundColor: theme.colors.primary,
                        borderRadius: theme.radii.sm,
                        opacity: busyLabel || contacts.length === 0 ? 0.5 : 1,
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
                      Scan Local Photos
                    </Text>
                  </Pressable>

                  {Object.entries(hitsByContact).map(([friendName, friendHits]) => (
                    <View key={friendName} style={styles.hitSection}>
                      <Text
                        style={{
                          color: theme.colors.onSurface,
                          fontFamily: theme.fonts.uiBold,
                          fontSize: 14,
                        }}
                      >
                        Found {friendHits.length} photos with {friendName}
                      </Text>
                      <View style={styles.thumbGrid}>
                        {friendHits.map((hit) => {
                          const isSelected = selectedUris.has(hit.mediaUri);
                          return (
                            <Pressable
                              key={`${hit.itemId}-${hit.contactId}`}
                              accessibilityRole="checkbox"
                              accessibilityLabel={`Select matched photo from ${hit.date} with ${hit.contactName}`}
                              accessibilityState={{ checked: isSelected }}
                              onPress={() => toggleSelectUri(hit.mediaUri)}
                              style={[
                                styles.thumbCard,
                                {
                                  borderColor: isSelected
                                    ? theme.colors.primary
                                    : theme.colors.outline,
                                  borderWidth: isSelected ? 2 : 1,
                                  borderRadius: theme.radii.sm,
                                },
                              ]}
                            >
                              <Image source={{ uri: hit.mediaUri }} style={styles.thumbImg} />
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  ))}

                  {hits.length > 0 && (
                    <>
                      <PaperDivider />
                      {tripGroups.length > 0 && (
                        <Text
                          style={{
                            color: theme.colors.onSurfaceMuted,
                            fontFamily: theme.fonts.uiMedium,
                            fontSize: 12,
                          }}
                        >
                          Target trip: {tripGroups.find((g) => g.id === selectedTripId)?.name || tripGroups[0].name}
                        </Text>
                      )}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Send selected photos via Ephemeral Relay"
                        disabled={selectedUris.size === 0 || Boolean(busyLabel)}
                        onPress={() => void handleSendSelected()}
                        style={[
                          styles.primaryBtn,
                          {
                            backgroundColor: theme.colors.primary,
                            borderRadius: theme.radii.sm,
                            opacity: selectedUris.size === 0 || busyLabel ? 0.5 : 1,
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
                          Send via Ephemeral Relay ({selectedUris.size})
                        </Text>
                      </Pressable>
                    </>
                  )}
                </PaperSurface>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Delete All Face-Match Data"
                  onPress={() => void handleDeleteAll()}
                  style={[
                    styles.dangerBtn,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.danger,
                      borderRadius: theme.radii.sm,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: theme.colors.danger,
                      fontFamily: theme.fonts.uiBold,
                      fontSize: 14,
                    }}
                  >
                    Delete All Face-Match Data
                  </Text>
                </Pressable>
              </>
            )}
          </PaywallGate>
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
  scrollContent: { padding: 16, gap: 14, paddingBottom: 40 },
  card: { padding: 16, gap: 12 },
  busyRow: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowGap: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: { minHeight: 44, borderWidth: 1, paddingHorizontal: 12, fontSize: 13 },
  primaryBtn: { minHeight: 44, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  secondaryBtn: {
    minHeight: 44,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  dangerBtn: { minHeight: 44, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  qrBlock: { gap: 10, alignItems: 'center', paddingVertical: 6 },
  hitSection: { gap: 8, marginTop: 4 },
  thumbGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thumbCard: { overflow: 'hidden', width: 84, height: 84 },
  thumbImg: { width: '100%', height: '100%' },
});
