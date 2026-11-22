import * as ExpoImagePicker from 'expo-image-picker';

export interface IPickedImage {
  uri: string;
  width: number;
  height: number;
  fileSize?: number;
  mimeType?: string;
  fileName?: string;
}

export interface IImagePicker {
  requestMediaLibraryPermissionsAsync(): Promise<boolean>;
  requestCameraPermissionsAsync(): Promise<boolean>;
  launchImageLibraryAsync(): Promise<IPickedImage | null>;
  launchCameraAsync(): Promise<IPickedImage | null>;
}

export class PlatformImagePicker implements IImagePicker {
  async requestMediaLibraryPermissionsAsync(): Promise<boolean> {
    try {
      const { status } = await ExpoImagePicker.requestMediaLibraryPermissionsAsync();
      return status === 'granted';
    } catch {
      return true;
    }
  }

  async requestCameraPermissionsAsync(): Promise<boolean> {
    try {
      const { status } = await ExpoImagePicker.requestCameraPermissionsAsync();
      return status === 'granted';
    } catch {
      return true;
    }
  }

  async launchImageLibraryAsync(): Promise<IPickedImage | null> {
    try {
      const result = await ExpoImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 1,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return null;
      }

      const asset = result.assets[0];
      return {
        uri: asset.uri,
        width: asset.width,
        height: asset.height,
        fileSize: asset.fileSize,
        mimeType: asset.mimeType ?? 'image/jpeg',
        fileName: asset.fileName ?? 'photo.jpg',
      };
    } catch {
      return null;
    }
  }

  async launchCameraAsync(): Promise<IPickedImage | null> {
    try {
      const result = await ExpoImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 1,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return null;
      }

      const asset = result.assets[0];
      return {
        uri: asset.uri,
        width: asset.width,
        height: asset.height,
        fileSize: asset.fileSize,
        mimeType: asset.mimeType ?? 'image/jpeg',
        fileName: asset.fileName ?? 'camera.jpg',
      };
    } catch {
      return null;
    }
  }
}

export const imagePicker: IImagePicker = new PlatformImagePicker();
