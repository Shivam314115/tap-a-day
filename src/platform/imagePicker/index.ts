import * as ExpoImagePicker from 'expo-image-picker';

export interface IPickedImage {
  uri: string;
  width: number;
  height: number;
  assetId?: string | null;
  type?: 'image' | 'video' | null;
  durationSec?: number | null;
  fileSize?: number;
  mimeType?: string;
  fileName?: string;
}

export interface IVideoPickerOptions {
  maxDurationSec?: number;
}

export interface IImagePicker {
  requestMediaLibraryPermissionsAsync(): Promise<boolean>;
  requestCameraPermissionsAsync(): Promise<boolean>;
  launchImageLibraryAsync(): Promise<IPickedImage | null>;
  launchCameraAsync(): Promise<IPickedImage | null>;
  launchVideoLibraryAsync(options?: IVideoPickerOptions): Promise<IPickedImage | null>;
  launchVideoCameraAsync(options?: IVideoPickerOptions): Promise<IPickedImage | null>;
}

function mapAssetToPickedMedia(
  asset: ExpoImagePicker.ImagePickerAsset,
  fallbackType: 'image' | 'video',
): IPickedImage {
  const isVideo = asset.type === 'video' || fallbackType === 'video';
  const durationSec =
    typeof asset.duration === 'number' && asset.duration > 0
      ? Math.max(1, Math.round(asset.duration / 1000))
      : null;

  return {
    uri: asset.uri,
    width: asset.width,
    height: asset.height,
    assetId: asset.assetId ?? null,
    type: isVideo ? 'video' : 'image',
    durationSec,
    fileSize: asset.fileSize,
    mimeType: asset.mimeType ?? (isVideo ? 'video/mp4' : 'image/jpeg'),
    fileName: asset.fileName ?? (isVideo ? 'video.mp4' : 'photo.jpg'),
  };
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

      return mapAssetToPickedMedia(result.assets[0], 'image');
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

      return mapAssetToPickedMedia(result.assets[0], 'image');
    } catch {
      return null;
    }
  }

  async launchVideoLibraryAsync(
    options: IVideoPickerOptions = {},
  ): Promise<IPickedImage | null> {
    try {
      const result = await ExpoImagePicker.launchImageLibraryAsync({
        mediaTypes: ['videos'],
        allowsEditing: false,
        videoMaxDuration: options.maxDurationSec,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return null;
      }

      return mapAssetToPickedMedia(result.assets[0], 'video');
    } catch {
      return null;
    }
  }

  async launchVideoCameraAsync(
    options: IVideoPickerOptions = {},
  ): Promise<IPickedImage | null> {
    try {
      const result = await ExpoImagePicker.launchCameraAsync({
        mediaTypes: ['videos'],
        allowsEditing: false,
        videoMaxDuration: options.maxDurationSec ?? 120,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return null;
      }

      return mapAssetToPickedMedia(result.assets[0], 'video');
    } catch {
      return null;
    }
  }
}

export const imagePicker: IImagePicker = new PlatformImagePicker();
