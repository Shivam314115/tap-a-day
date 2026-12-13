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
import {
  Lora_400Regular,
  Lora_700Bold,
  Lora_400Regular_Italic,
  Lora_700Bold_Italic,
} from '@expo-google-fonts/lora';
import {
  Inter_400Regular,
  Inter_700Bold,
  Inter_400Regular_Italic,
} from '@expo-google-fonts/inter';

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
  Lora_400Regular,
  Lora_700Bold,
  Lora_400Regular_Italic,
  Lora_700Bold_Italic,
  Inter_400Regular,
  Inter_700Bold,
  Inter_400Regular_Italic,
};

export function useAppFonts() {
  const [fontsLoaded, fontError] = useFonts(fontMap);
  return {
    fontsLoaded: fontsLoaded || Boolean(fontError),
    fontError,
  };
}
