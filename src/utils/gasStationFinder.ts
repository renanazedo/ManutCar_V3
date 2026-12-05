import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const SAVED_STATIONS_KEY = '@manutcar_saved_station_coords';
const PHOTON_REVERSE_URL = 'https://photon.komoot.io/reverse';
const NOMINATIM_SEARCH_URL = 'https://nominatim.openstreetmap.org/search';
const API_TIMEOUT_MS = 4000;
const GEOLOCATION_TIMEOUT_MS = 5000;
const NEARBY_RADIUS_METERS = 150;

interface SavedStation {
  name: string;
  lat: number;
  lon: number;
}

interface PhotonFeature {
  geometry?: {
    coordinates?: [number, number];
  };
  properties?: {
    name?: string;
    brand?: string;
    operator?: string;
  };
}

interface PhotonResponse {
  features?: PhotonFeature[];
}

interface NominatimPlace {
  lat?: string;
  lon?: string;
  name?: string;
  extratags?: {
    brand?: string;
    operator?: string;
  };
}

function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function getCurrentPosition(): Promise<{ latitude: number; longitude: number } | null> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve(null);
      return;
    }

    const timeoutId = setTimeout(() => {
      resolve(null);
    }, GEOLOCATION_TIMEOUT_MS);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timeoutId);
        resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
      },
      () => {
        clearTimeout(timeoutId);
        resolve(null);
      },
      { enableHighAccuracy: true, timeout: GEOLOCATION_TIMEOUT_MS, maximumAge: 10000 }
    );
  });
}

async function getSavedStations(): Promise<SavedStation[]> {
  try {
    const stored = await AsyncStorage.getItem(SAVED_STATIONS_KEY);
    if (!stored) return [];
    const parsed = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveStations(stations: SavedStation[]): Promise<void> {
  try {
    await AsyncStorage.setItem(SAVED_STATIONS_KEY, JSON.stringify(stations));
  } catch {
    // Silenciosamente ignora erros de storage
  }
}

function findClosestLocalStation(
  stations: SavedStation[],
  lat: number,
  lon: number
): string | null {
  let closest: { name: string; distance: number } | null = null;
  for (const station of stations) {
    const distance = haversineDistance(lat, lon, station.lat, station.lon);
    if (distance <= NEARBY_RADIUS_METERS) {
      if (!closest || distance < closest.distance) {
        closest = { name: station.name, distance };
      }
    }
  }
  return closest?.name ?? null;
}

/**
 * Queries Photon reverse geocoding for nearby fuel amenities.
 * Returns `undefined` on network/HTTP failure so the caller can fall back to Nominatim.
 */
async function fetchFromPhoton(lat: number, lon: number): Promise<string | null | undefined> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  try {
    const url = `${PHOTON_REVERSE_URL}?lat=${lat}&lon=${lon}&radius=0.15&limit=5&osm_tag=amenity:fuel`;
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (!response.ok) return undefined;

    const data: PhotonResponse = await response.json();
    const features = data.features ?? [];
    let closest: { name: string; distance: number } | null = null;

    for (const feature of features) {
      const coords = feature.geometry?.coordinates;
      if (!coords || coords.length < 2) continue;

      const [elLon, elLat] = coords;
      if (!Number.isFinite(elLat) || !Number.isFinite(elLon)) continue;

      const distance = haversineDistance(lat, lon, elLat, elLon);
      if (distance > NEARBY_RADIUS_METERS) continue;

      const name =
        feature.properties?.name ||
        feature.properties?.brand ||
        feature.properties?.operator;
      if (name && (!closest || distance < closest.distance)) {
        closest = { name, distance };
      }
    }

    return closest?.name ?? null;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Fallback lookup via Nominatim bounded search when Photon is unavailable.
 */
async function fetchFromNominatim(lat: number, lon: number): Promise<string | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  try {
    const deltaLat = 0.0015;
    const deltaLon = 0.0015 / Math.max(Math.cos((lat * Math.PI) / 180), 0.1);
    const viewbox = `${(lon - deltaLon).toFixed(6)},${(lat + deltaLat).toFixed(6)},${(lon + deltaLon).toFixed(6)},${(lat - deltaLat).toFixed(6)}`;
    const url = `${NOMINATIM_SEARCH_URL}?format=jsonv2&q=%5Bfuel%5D&viewbox=${viewbox}&bounded=1&limit=5&extratags=1`;

    const headers: Record<string, string> =
      Platform.OS === 'web'
        ? { Accept: 'application/json' }
        : { Accept: 'application/json', 'User-Agent': 'ManutCar/3.0' };

    const response = await fetch(url, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });

    if (!response.ok) return null;

    const places: NominatimPlace[] = await response.json();
    if (!Array.isArray(places)) return null;

    let closest: { name: string; distance: number } | null = null;

    for (const place of places) {
      const elLat = Number(place.lat);
      const elLon = Number(place.lon);
      if (!Number.isFinite(elLat) || !Number.isFinite(elLon)) continue;

      const distance = haversineDistance(lat, lon, elLat, elLon);
      if (distance > NEARBY_RADIUS_METERS) continue;

      const name =
        place.name ||
        place.extratags?.brand ||
        place.extratags?.operator;
      if (name && (!closest || distance < closest.distance)) {
        closest = { name, distance };
      }
    }

    return closest?.name ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function detectNearbyGasStation(): Promise<string | null> {
  try {
    const coords = await getCurrentPosition();
    if (!coords) return null;

    const savedStations = await getSavedStations();
    const localMatch = findClosestLocalStation(savedStations, coords.latitude, coords.longitude);
    if (localMatch) return localMatch;

    const photonMatch = await fetchFromPhoton(coords.latitude, coords.longitude);
    if (photonMatch !== undefined) return photonMatch;

    return await fetchFromNominatim(coords.latitude, coords.longitude);
  } catch {
    return null;
  }
}

export async function rememberStationCoords(name: string): Promise<void> {
  try {
    const coords = await getCurrentPosition();
    if (!coords) return;

    const stations = await getSavedStations();
    const trimmedName = name.trim();
    if (!trimmedName) return;

    const isDuplicate = stations.some(
      (s) =>
        s.name.toLowerCase() === trimmedName.toLowerCase() &&
        haversineDistance(s.lat, s.lon, coords.latitude, coords.longitude) < 50
    );
    if (isDuplicate) return;

    stations.push({ name: trimmedName, lat: coords.latitude, lon: coords.longitude });
    if (stations.length > 50) stations.splice(0, stations.length - 50);
    await saveStations(stations);
  } catch {
    // Silenciosamente ignora todos os erros
  }
}
