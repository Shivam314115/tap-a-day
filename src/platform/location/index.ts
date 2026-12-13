import * as Location from 'expo-location';

export interface ILocationCoords {
  lat: number;
  lng: number;
}

export interface ILocation {
  requestPermissionsAsync(): Promise<boolean>;
  getPermissionsAsync(): Promise<boolean>;
  getCurrentLocationAsync(): Promise<ILocationCoords | null>;
  reverseGeocodeAsync(lat: number, lng: number): Promise<string | null>;
  geocodeAsync(address: string): Promise<ILocationCoords | null>;
  detectPlaceAsync(): Promise<{ placeName: string; coords: ILocationCoords } | null>;
}

export function formatGeocodedAddress(
  address: Partial<Location.LocationGeocodedAddress>,
): string | null {
  const parts: string[] = [];

  const name = address.name?.trim();
  const street = address.street?.trim();
  const district = address.district?.trim();
  const city = address.city?.trim() || address.subregion?.trim();
  const region = address.region?.trim();
  const country = address.country?.trim();

  // If name exists and is descriptive (not just a house/street number)
  if (name && isNaN(Number(name))) {
    parts.push(name);
  } else if (street) {
    parts.push(street);
  }

  if (district && district !== city && !parts.includes(district)) {
    parts.push(district);
  }

  if (city && !parts.includes(city)) {
    parts.push(city);
  }

  if (region && region !== city && !parts.includes(region)) {
    parts.push(region);
  }

  if (country && !parts.includes(country)) {
    parts.push(country);
  }

  if (parts.length === 0) return null;
  return parts.slice(0, 3).join(', ');
}

class ExpoLocation implements ILocation {
  async requestPermissionsAsync(): Promise<boolean> {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      return status === 'granted';
    } catch {
      return false;
    }
  }

  async getPermissionsAsync(): Promise<boolean> {
    try {
      const { status } = await Location.getForegroundPermissionsAsync();
      return status === 'granted';
    } catch {
      return false;
    }
  }

  async getCurrentLocationAsync(): Promise<ILocationCoords | null> {
    try {
      const locationResult = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      if (!locationResult?.coords) return null;
      return {
        lat: locationResult.coords.latitude,
        lng: locationResult.coords.longitude,
      };
    } catch {
      return null;
    }
  }

  async reverseGeocodeAsync(_lat: number, _lng: number): Promise<string | null> {
    // Strict local-only constraint: avoid OS network geocoder requests.
    return null;
  }

  async geocodeAsync(_address: string): Promise<ILocationCoords | null> {
    // Strict local-only constraint: avoid OS network geocoder requests.
    return null;
  }

  async detectPlaceAsync(): Promise<{ placeName: string; coords: ILocationCoords } | null> {
    const granted = await this.requestPermissionsAsync();
    if (!granted) return null;

    const coords = await this.getCurrentLocationAsync();
    if (!coords) return null;

    return {
      placeName: `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`,
      coords,
    };
  }
}

export const platformLocation: ILocation = new ExpoLocation();
export const location: ILocation = platformLocation;
