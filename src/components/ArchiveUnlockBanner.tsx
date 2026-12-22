import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/src/theme';
import { useReducedMotion } from '@/src/animation';

export interface ArchiveUnlockBannerProps {
  visible: boolean;
  confirmVisible: boolean;
  onRequestUnlock: () => void;
  onConfirmUnlock: () => void;
  onCancelUnlock: () => void;
  compactMessage?: string;
}

/**
 * Replaces the hard 30-day lock banner with a calm "Archived" pill
 * and an explicit confirmation dialog to unlock editing for the session.
 */
export function ArchiveUnlockBanner({
  visible,
  confirmVisible,
  onRequestUnlock,
  onConfirmUnlock,
  onCancelUnlock,
  compactMessage = 'Archived (30+ days old) · read-only',
}: ArchiveUnlockBannerProps) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();

  if (!visible && !confirmVisible) {
    return null;
  }

  return (
    <>
      {visible && (
        <View
          style={[
            styles.banner,
            {
              backgroundColor: theme.colors.surfaceVariant,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.sm,
            },
          ]}
        >
          <View style={styles.leftRow}>
            <View
              style={[
                styles.archivedPill,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.full,
                },
              ]}
            >
              <Ionicons name="archive-outline" size={14} color={theme.colors.onSurfaceMuted} />
              <Text
                style={[
                  styles.archivedPillText,
                  { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                ]}
              >
                Archived
              </Text>
            </View>
            <Text
              numberOfLines={2}
              style={[
                styles.bannerText,
                { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              {compactMessage}
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Unlock archived memory to edit"
            onPress={onRequestUnlock}
            style={({ pressed }) => [
              styles.unlockBtn,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.inkOutline,
                borderRadius: theme.radii.sm,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Ionicons name="lock-open-outline" size={14} color={theme.colors.primary} />
            <Text
              style={[
                styles.unlockBtnText,
                { color: theme.colors.primary, fontFamily: theme.fonts.uiBold },
              ]}
            >
              Unlock to Edit
            </Text>
          </Pressable>
        </View>
      )}

      <Modal
        visible={confirmVisible}
        transparent
        animationType={reducedMotion ? 'none' : 'fade'}
        onRequestClose={onCancelUnlock}
      >
        <View style={[styles.backdrop, { backgroundColor: theme.colors.backdrop }]}>
          <View
            accessibilityViewIsModal
            style={[
              styles.modalCard,
              theme.shadows.paper,
              {
                backgroundColor: theme.colors.background,
                borderColor: theme.colors.inkOutline,
                borderRadius: theme.radii.md,
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <Ionicons name="archive-outline" size={20} color={theme.colors.primary} />
              <Text
                style={[
                  styles.modalTitle,
                  { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                ]}
              >
                Unlock Archived Memory?
              </Text>
            </View>
            <Text
              style={[
                styles.modalBody,
                { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              This memory is over 30 days old. Unlock to make changes?
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel unlocking archived memory"
                onPress={onCancelUnlock}
                style={({ pressed }) => [
                  styles.modalSecondaryBtn,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.sm,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.modalBtnText,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Confirm unlock archived memory"
                onPress={onConfirmUnlock}
                style={({ pressed }) => [
                  styles.modalPrimaryBtn,
                  {
                    backgroundColor: theme.colors.primary,
                    borderColor: theme.colors.inkOutline,
                    borderRadius: theme.radii.sm,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.modalBtnText,
                    { color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  Unlock
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    marginBottom: 12,
  },
  leftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 170,
    gap: 8,
  },
  archivedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  archivedPillText: {
    fontSize: 12,
  },
  bannerText: {
    fontSize: 12,
    lineHeight: 17,
    flex: 1,
  },
  unlockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    justifyContent: 'center',
  },
  unlockBtnText: {
    fontSize: 13,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderWidth: 1.5,
    padding: 18,
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: {
    fontSize: 17,
  },
  modalBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  modalSecondaryBtn: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalPrimaryBtn: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBtnText: {
    fontSize: 14,
  },
});
