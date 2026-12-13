import React, { Component, ErrorInfo, ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { NotebookBackground, PaperSurface } from '@/src/components';
import { useTheme } from '@/src/theme';

interface ErrorFallbackProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function StartupErrorFallback({
  title = 'Something went wrong',
  message,
  onRetry,
  retryLabel = 'Try Again',
}: ErrorFallbackProps) {
  const theme = useTheme();
  return (
    <NotebookBackground variant="plainPaper">
      <View style={styles.container}>
        <PaperSurface style={styles.card}>
          <Text
            style={[
              styles.title,
              { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
            ]}
          >
            {title}
          </Text>
          <Text
            style={[
              styles.message,
              { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
            ]}
          >
            {message}
          </Text>
          {onRetry && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={retryLabel}
              onPress={onRetry}
              style={[
                styles.retryButton,
                {
                  backgroundColor: theme.colors.primary,
                  borderRadius: theme.radii.sm,
                },
              ]}
            >
              <Text
                style={[
                  styles.retryText,
                  { color: theme.colors.onPrimary, fontFamily: theme.fonts.uiSemiBold },
                ]}
              >
                {retryLabel}
              </Text>
            </Pressable>
          )}
        </PaperSurface>
      </View>
    </NotebookBackground>
  );
}

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: null,
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error.',
    };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Kept strictly local; no external crash telemetry.
  }

  handleReset = (): void => {
    this.setState({ hasError: false, errorMessage: null });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <StartupErrorFallback
          title="Tap a Day recovered from an error"
          message={
            this.state.errorMessage ||
            'A page hit an unexpected error. Your saved entries remain safe in local storage.'
          }
          onRetry={this.handleReset}
          retryLabel="Reload View"
        />
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    padding: 20,
    gap: 12,
  },
  title: {
    fontSize: 18,
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
  },
  retryButton: {
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  retryText: {
    fontSize: 15,
  },
});
