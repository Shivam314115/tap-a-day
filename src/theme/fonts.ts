import { Platform } from 'react-native';
import {
  useFonts,
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_600SemiBold,
  DMSans_700Bold,
} from '@expo-google-fonts/dm-sans';
import { IndieFlower_400Regular } from '@expo-google-fonts/indie-flower';
import { ShadowsIntoLight_400Regular } from '@expo-google-fonts/shadows-into-light';
import { DawningofaNewDay_400Regular } from '@expo-google-fonts/dawning-of-a-new-day';

export const SYSTEM_UI_FALLBACK = Platform.select({
  ios: 'System',
  android: 'sans-serif',
  default: 'sans-serif',
});

export const SYSTEM_HANDWRITING_FALLBACK = Platform.select({
  ios: 'Bradley Hand',
  android: 'casual',
  default: 'cursive',
});

export const fontMap = {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_600SemiBold,
  DMSans_700Bold,
  IndieFlower_400Regular,
  ShadowsIntoLight_400Regular,
  DawningofaNewDay_400Regular,
};

export function useAppFonts() {
  const [fontsLoaded, fontError] = useFonts(fontMap);
  return {
    fontsLoaded: fontsLoaded || Boolean(fontError),
    fontError,
  };
}
