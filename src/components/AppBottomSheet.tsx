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
        <View style={styles.backdrop}>
          <TouchableWithoutFeedback>
            <View
              style={[
                styles.sheet,
                {
                  backgroundColor: theme.colors.surface,
                  borderTopLeftRadius: theme.radii.lg,
                  borderTopRightRadius: theme.radii.lg,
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
                    backgroundColor: theme.colors.outline,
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

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopWidth: 1,
    minHeight: 220,
    width: '100%',
  },
  handle: {
    width: 40,
    height: 4,
    alignSelf: 'center',
    marginBottom: 16,
  },
});
