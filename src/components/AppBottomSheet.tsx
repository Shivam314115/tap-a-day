import React from 'react';
import {
  Modal,
  View,
  StyleSheet,
  ViewStyle,
  TouchableWithoutFeedback,
} from 'react-native';
import { useTheme } from '@/src/theme';

export interface AppBottomSheetProps {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  style?: ViewStyle;
}

export function AppBottomSheet({ visible, onClose, children, style }: AppBottomSheetProps) {
  const theme = useTheme();

  return (
    <Modal
      transparent
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={[styles.backdrop, { backgroundColor: theme.colors.backdrop }]}>
          <TouchableWithoutFeedback>
            <View
              style={[
                styles.sheet,
                theme.shadows.sheet,
                {
                  backgroundColor: theme.colors.surface,
                  borderTopLeftRadius: theme.radii.lg,
                  borderTopRightRadius: theme.radii.lg,
                  borderTopWidth: 1,
                  borderColor: theme.colors.outline,
                  paddingHorizontal: theme.spacing.screenPadding,
                  paddingBottom: theme.spacing.xl,
                  paddingTop: theme.spacing.md,
                },
                style,
              ]}
            >
              <View
                style={[
                  styles.handle,
                  {
                    backgroundColor: theme.colors.notebook.marginPink,
                    borderRadius: theme.radii.full,
                  },
                ]}
              />
              {children}
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

export const PaperBottomSheet = AppBottomSheet;

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopWidth: 1,
    minHeight: 220,
    width: '100%',
  },
  handle: {
    width: 44,
    height: 4,
    alignSelf: 'center',
    marginBottom: 16,
  },
});
