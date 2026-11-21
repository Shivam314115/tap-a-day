export interface ILocationCoords {
  lat: number;
  lng: number;
}

export interface ILocation {
  requestPermissionsAsync(): Promise<boolean>;
  getCurrentLocationAsync(): Promise<ILocationCoords | null>;
  reverseGeocodeAsync(lat: number, lng: number): Promise<string | null>;
}

class DefaultLocation implements ILocation {
  async requestPermissionsAsync(): Promise<boolean> {
    return true;
  }

  async getCurrentLocationAsync(): Promise<ILocationCoords | null> {
    return { lat: 15.2993, lng: 74.124 };
  }

  async reverseGeocodeAsync(lat: number, lng: number): Promise<string | null> {
    return 'Goa, India';
  }
}

export const location: ILocation = new DefaultLocation();
