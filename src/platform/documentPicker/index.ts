import { Alert } from 'react-native';

export interface PickedDocumentAsset {
  uri: string;
  name: string;
  size?: number;
  mimeType?: string;
}

export interface SafeDocumentPickerResult {
  canceled: boolean;
  assets: PickedDocumentAsset[] | null;
  unavailable?: boolean;
}

export async function pickDocumentSafe(options: {
  type?: string | string[];
  copyToCacheDirectory?: boolean;
  multiple?: boolean;
}): Promise<SafeDocumentPickerResult> {
  try {
    // Lazy-require so routes never crash on load if ExpoDocumentPicker is not linked
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-document-picker') as {
      getDocumentAsync?: (opts: typeof options) => Promise<SafeDocumentPickerResult>;
    };
    if (typeof mod?.getDocumentAsync !== 'function') {
      Alert.alert(
        'File Picker Unavailable',
        'Document picking requires a native build with ExpoDocumentPicker linked.',
      );
      return { canceled: true, assets: null, unavailable: true };
    }
    return await mod.getDocumentAsync(options);
  } catch {
    Alert.alert(
      'File Picker Unavailable',
      'Document picking is not available in this build.',
    );
    return { canceled: true, assets: null, unavailable: true };
  }
}
