import React, { useEffect, useState } from 'react';
import { Animated, View, Text, Pressable, StyleSheet } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/src/theme';
import { isTestEnvironment, usePressAnimation, useReducedMotion } from '@/src/animation';
import { haptics } from '@/src/platform/haptics';

const TAB_CONFIG: Record<
  string,
  {
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    activeIcon: keyof typeof Ionicons.glyphMap;
  }
> = {
  home: {
    label: 'Today',
    icon: 'book-outline',
    activeIcon: 'book',
  },
  calendar: {
    label: 'Calendar',
    icon: 'calendar-outline',
    activeIcon: 'calendar',
  },
  search: {
    label: 'Search',
    icon: 'search-outline',
    activeIcon: 'search',
  },
  settings: {
    label: 'Shelf',
    icon: 'bookmark-outline',
    activeIcon: 'bookmark',
  },
};

interface NotebookTabItemProps {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
  isFocused: boolean;
  onPress: () => void;
}

function NotebookTabItem({
  label,
  icon,
  activeIcon,
  isFocused,
  onPress,
}: NotebookTabItemProps) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const { animatedStyle: pressStyle, pressHandlers } = usePressAnimation({
    scaleTo: 0.94,
    translateY: 1,
    haptic: false,
  });

  const [focusAnim] = useState(() => new Animated.Value(isFocused ? 1 : 0));

  useEffect(() => {
    if (reducedMotion || isTestEnvironment()) {
      focusAnim.setValue(isFocused ? 1 : 0);
      return;
    }
    const anim = Animated.timing(focusAnim, {
      toValue: isFocused ? 1 : 0,
      duration: theme.motion.duration.normal,
      easing: theme.motion.easing.paperEnter,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [focusAnim, isFocused, reducedMotion, theme.motion.duration.normal, theme.motion.easing.paperEnter]);

  const underlineScaleX = focusAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.05, 1],
  });
  const iconTranslateY = focusAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -1.5],
  });

  return (
    <Animated.View style={[styles.tabWrapper, pressStyle]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={isFocused ? { selected: true } : {}}
        accessibilityLabel={`Navigation to ${label}`}
        onPress={() => {
          if (!isFocused) haptics.selection();
          onPress();
        }}
        onPressIn={pressHandlers.onPressIn}
        onPressOut={pressHandlers.onPressOut}
        style={({ pressed }) => [
          styles.tabButton,
          { opacity: pressed ? 0.78 : 1 },
        ]}
      >
        <Animated.View style={{ transform: [{ translateY: iconTranslateY }] }}>
          <Ionicons
            name={isFocused ? activeIcon : icon}
            size={21}
            color={
              isFocused
                ? theme.colors.primary
                : theme.colors.onSurfaceMuted
            }
          />
        </Animated.View>
        <Text
          style={[
            styles.tabLabel,
            {
              color: isFocused
                ? theme.colors.onSurface
                : theme.colors.onSurfaceMuted,
              fontFamily: isFocused
                ? theme.fonts.uiBold
                : theme.fonts.uiMedium,
            },
          ]}
        >
          {label}
        </Text>
        <Animated.View
          style={[
            styles.activeIndicator,
            {
              backgroundColor: theme.colors.primary,
              borderRadius: theme.radii.full,
              opacity: focusAnim,
              transform: [{ scaleX: underlineScaleX }],
            },
          ]}
        />
      </Pressable>
    </Animated.View>
  );
}

function NotebookTabBar(props: any) {
  const { state, navigation } = props;
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.tabBarContainer,
        {
          backgroundColor: theme.colors.surface,
          borderTopColor: theme.colors.outline,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
      <View style={styles.tabsRow}>
        {state.routes.map((route: any, index: number) => {
          const isFocused = state.index === index;
          const cfg = TAB_CONFIG[route.name] || {
            label: route.name,
            icon: 'ellipse-outline' as const,
            activeIcon: 'ellipse' as const,
          };

          const onPress = () => {
            const event = navigation?.emit
              ? navigation.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                })
              : props.emitter?.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });

            if (!isFocused && !event?.defaultPrevented) {
              if (props.navigateToTab) {
                props.navigateToTab(route.key);
              } else if (navigation?.navigate) {
                navigation.navigate(route.name);
              }
            }
          };

          return (
            <NotebookTabItem
              key={route.key}
              label={cfg.label}
              icon={cfg.icon}
              activeIcon={cfg.activeIcon}
              isFocused={isFocused}
              onPress={onPress}
            />
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <NotebookTabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tabs.Screen name="home" options={{ title: 'Today' }} />
      <Tabs.Screen name="calendar" options={{ title: 'Calendar' }} />
      <Tabs.Screen name="search" options={{ title: 'Search' }} />
      <Tabs.Screen name="settings" options={{ title: 'Shelf' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBarContainer: {
    borderTopWidth: 1,
    paddingTop: 8,
    paddingHorizontal: 8,
  },
  tabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  tabWrapper: {
    flex: 1,
  },
  tabButton: {
    width: '100%',
    minHeight: 48,
    paddingVertical: 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabLabel: {
    fontSize: 11,
    letterSpacing: 0.2,
  },
  activeIndicator: {
    width: 22,
    height: 2.5,
    marginTop: 2,
  },
});
