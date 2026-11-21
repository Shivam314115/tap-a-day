export interface IPickedImage {
  uri: string;
  width: number;
  height: number;
}

export interface IImagePicker {
  requestMediaLibraryPermissionsAsync(): Promise<boolean>;
  requestCameraPermissionsAsync(): Promise<boolean>;
  launchImageLibraryAsync(): Promise<IPickedImage | null>;
  launchCameraAsync(): Promise<IPickedImage | null>;
}

class DefaultImagePicker implements IImagePicker {
  async requestMediaLibraryPermissionsAsync(): Promise<boolean> {
    return true;
  }

  async requestCameraPermissionsAsync(): Promise<boolean> {
    return true;
  }

  async launchImageLibraryAsync(): Promise<IPickedImage | null> {
    return {
      uri: 'file:///mock/image.jpg',
      width: 1920,
      height: 1080,
    };
  }

  async launchCameraAsync(): Promise<IPickedImage | null> {
    return {
      uri: 'file:///mock/camera.jpg',
      width: 1920,
      height: 1080,
    };
  }
}

export const imagePicker: IImagePicker = new DefaultImagePicker();
