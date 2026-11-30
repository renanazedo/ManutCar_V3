import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const SAVED_STATIONS_KEY = '@manutcar_saved_station_coords';
const OVERPASS_API_URL = 'https://overpass-api.de/api/interpreter';
const OVERPASS_TIMEOUT_MS = 4000;
const GEOLOCATION_TIMEOUT_MS = 5000;
const NEARBY_RADIUS_METERS = 150;
const OVERPASS_SEARCH_RADIUS_METERS = 120;

interface SavedStation {
  name: string;
  lat: number;
  lon: number;
}

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: {
    name?: string;
    brand?: string;
    'brand:wikidata'?: string;
    operator?: string;
  };
}

interface OverpassResponse {
  elements: OverpassElement[];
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

async function fetchFromOverpass(lat: number, lon: number): Promise<string | null> {
  const query = `
    [out:json][timeout:3];
    (
      node["amenity"="fuel"](around:${OVERPASS_SEARCH_RADIUS_METERS},${lat},${lon});
      way["amenity"="fuel"](around:${OVERPASS_SEARCH_RADIUS_METERS},${lat},${lon});
    );
    out center tags;
  `;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), OVERPASS_TIMEOUT_MS);

    const response = await fetch(OVERPASS_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) return null;

    const data: OverpassResponse = await response.json();
    if (!data.elements?.length) return null;

    let closest: { name: string; distance: number } | null = null;

    for (const element of data.elements) {
      const elLat = element.lat ?? element.center?.lat;
      const elLon = element.lon ?? element.center?.lon;
      if (elLat === undefined || elLon === undefined) continue;

      const distance = haversineDistance(lat, lon, elLat, elLon);
      const name = element.tags?.name ?? element.tags?.brand ?? element.tags?.operator;
      if (name && (!closest || distance < closest.distance)) {
        closest = { name, distance };
      }
    }

    return closest?.name ?? null;
  } catch {
    return null;
  }
}

export async function detectNearbyGasStation(): Promise<string | null> {
  try {
    const coords = await getCurrentPosition();
    if (!coords) return null;

    const savedStations = await getSavedStations();
    const localMatch = findClosestLocalStation(savedStations, coords.latitude, coords.longitude);
    if (localMatch) return localMatch;

    const overpassMatch = await fetchFromOverpass(coords.latitude, coords.longitude);
    return overpassMatch;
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
