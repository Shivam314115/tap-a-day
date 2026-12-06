import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/src/theme';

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
    label: 'My Shelf',
    icon: 'bookmark-outline',
    activeIcon: 'bookmark',
  },
};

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
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={`Navigation to ${cfg.label}`}
              onPress={onPress}
              style={({ pressed }) => [
                styles.tabButton,
                { opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Ionicons
                name={isFocused ? cfg.activeIcon : cfg.icon}
                size={21}
                color={
                  isFocused
                    ? theme.colors.primary
                    : theme.colors.onSurfaceMuted
                }
              />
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
                {cfg.label}
              </Text>
              <View
                style={[
                  styles.activeIndicator,
                  {
                    backgroundColor: isFocused
                      ? theme.colors.primary
                      : 'transparent',
                    borderRadius: theme.radii.full,
                  },
                ]}
              />
            </Pressable>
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
      <Tabs.Screen name="settings" options={{ title: 'My Shelf' }} />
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
  tabButton: {
    flex: 1,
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
