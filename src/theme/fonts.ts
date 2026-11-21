import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import {
  Lora_400Regular,
  Lora_400Regular_Italic,
  Lora_700Bold,
} from '@expo-google-fonts/lora';

export const fontMap = {
  Inter: Inter_400Regular,
  'Inter-Medium': Inter_500Medium,
  'Inter-SemiBold': Inter_600SemiBold,
  'Inter-Bold': Inter_700Bold,
  Lora: Lora_400Regular,
  'Lora-Italic': Lora_400Regular_Italic,
  'Lora-Bold': Lora_700Bold,
};

export function useAppFonts() {
  const [fontsLoaded, fontError] = useFonts(fontMap);
  return { fontsLoaded, fontError };
}
