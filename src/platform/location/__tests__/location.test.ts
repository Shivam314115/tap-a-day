import * as Location from 'expo-location';
import { platformLocation, formatGeocodedAddress } from '../index';

describe('platformLocation (T7.1)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('formatGeocodedAddress', () => {
    it('formats full address correctly', () => {
      const formatted = formatGeocodedAddress({
        name: 'Baga Beach',
        district: 'North Goa',
        city: 'Calangute',
        region: 'Goa',
        country: 'India',
      });
      expect(formatted).toBe('Baga Beach, North Goa, Calangute');
    });

    it('handles numeric house numbers by falling back to street', () => {
      const formatted = formatGeocodedAddress({
        name: '42',
        street: 'Baker Street',
        city: 'London',
        country: 'United Kingdom',
      });
      expect(formatted).toBe('Baker Street, London, United Kingdom');
    });

    it('handles sparse address with only city and country', () => {
      const formatted = formatGeocodedAddress({
        city: 'Tokyo',
        country: 'Japan',
      });
      expect(formatted).toBe('Tokyo, Japan');
    });

    it('returns null for completely empty address', () => {
      const formatted = formatGeocodedAddress({});
      expect(formatted).toBeNull();
    });
  });

  describe('Location lifecycle methods', () => {
    it('requests permissions successfully', async () => {
      const granted = await platformLocation.requestPermissionsAsync();
      expect(granted).toBe(true);
      expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalled();
    });

    it('handles permission denial gracefully', async () => {
      jest
        .spyOn(Location, 'requestForegroundPermissionsAsync')
        .mockResolvedValueOnce({ granted: false, status: Location.PermissionStatus.DENIED } as any);

      const granted = await platformLocation.requestPermissionsAsync();
      expect(granted).toBe(false);
    });

    it('gets current location coordinates', async () => {
      const coords = await platformLocation.getCurrentLocationAsync();
      expect(coords).not.toBeNull();
      expect(coords?.lat).toBe(15.2993);
      expect(coords?.lng).toBe(74.124);
    });

    it('handles location error returning null', async () => {
      jest
        .spyOn(Location, 'getCurrentPositionAsync')
        .mockRejectedValueOnce(new Error('GPS unavailable'));

      const coords = await platformLocation.getCurrentLocationAsync();
      expect(coords).toBeNull();
    });

    it('reverseGeocodeAsync stays strictly offline and returns null', async () => {
      const name = await platformLocation.reverseGeocodeAsync(15.2993, 74.124);
      expect(name).toBeNull();
      expect(Location.reverseGeocodeAsync).not.toHaveBeenCalled();
    });

    it('geocodeAsync stays strictly offline and returns null', async () => {
      const coords = await platformLocation.geocodeAsync('Baga Beach, Goa');
      expect(coords).toBeNull();
      expect(Location.geocodeAsync).not.toHaveBeenCalled();
    });

    it('detectPlaceAsync auto-detects GPS coordinates locally without network geocoding', async () => {
      const result = await platformLocation.detectPlaceAsync();
      expect(result).not.toBeNull();
      expect(result?.placeName).toBe('15.2993, 74.1240');
      expect(result?.coords.lat).toBe(15.2993);
      expect(result?.coords.lng).toBe(74.124);
    });

    it('detectPlaceAsync returns null if permission is denied', async () => {
      jest
        .spyOn(Location, 'requestForegroundPermissionsAsync')
        .mockResolvedValueOnce({ granted: false, status: Location.PermissionStatus.DENIED } as any);

      const result = await platformLocation.detectPlaceAsync();
      expect(result).toBeNull();
    });
  });
});
