export interface ICompressOptions {
  maxWidth?: number;
  quality?: number;
}

export interface ICompressedImageResult {
  uri: string;
  sizeBytes: number;
}

export interface IImageCompressor {
  compressAsync(uri: string, options?: ICompressOptions): Promise<ICompressedImageResult>;
}

class DefaultImageCompressor implements IImageCompressor {
  async compressAsync(
    uri: string,
    options?: ICompressOptions,
  ): Promise<ICompressedImageResult> {
    return {
      uri,
      sizeBytes: 150 * 1024,
    };
  }
}

export const imageCompressor: IImageCompressor = new DefaultImageCompressor();
