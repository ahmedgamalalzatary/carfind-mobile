// Maps (contract 9): the cars of the latest sort or of an uploaded file, grouped by spot, searched,
// and sorted by distance from the user (MapsController, MapService).
import { matchesPlate } from '@/features/checks/rules';
import { formatDateTime, formatNumber } from '@/lib/format';

/** MapResultRowDto / MapUploadedFileRowDto */
export type MapRow = {
  id?: number;
  normalizedPlate: string;
  vehicleType: string | null;
  district: string | null;
  street: string | null;
  notes: string | null;
  recordedAt: string | null;
  recorderName: string | null;
  locationLink: string | null;
  latitude: number | null;
  longitude: number | null;
  datafileName?: string | null;
  dataFileName?: string | null;
  extraData: Record<string, string | null> | null;
};

/** MapResultDto */
export type LatestMap = { referralJobId: string; carCount: number; unresolvedCount: number; preparedAt: string; rows: MapRow[] };

/** MapUploadedFileDto */
export type UploadedMap = { id: string; fileName: string; rowCount: number; carCount: number; unresolvedCount: number; uploadedAt: string; rows: MapRow[] };

export type MapCar = {
  key: string;
  plate: string;
  vehicleType: string | null;
  district: string | null;
  street: string | null;
  notes: string | null;
  recordedAt: string | null;
  recorderName: string | null;
  locationLink: string | null;
  latitude: number | null;
  longitude: number | null;
  source: string | null;
  /** The referral file's own columns (make, model, colour, year…). */
  extra: [string, string][];
};

const usable = (lat: number | null, lng: number | null) =>
  lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

export function toCars(rows: MapRow[]): MapCar[] {
  return rows.map((r, i) => ({
    key: r.id !== undefined ? String(r.id) : `${r.normalizedPlate}-${i}`,
    plate: r.normalizedPlate,
    vehicleType: r.vehicleType,
    district: r.district,
    street: r.street,
    notes: r.notes,
    recordedAt: r.recordedAt,
    recorderName: r.recorderName,
    locationLink: r.locationLink,
    latitude: usable(r.latitude, r.longitude) ? r.latitude : null,
    longitude: usable(r.latitude, r.longitude) ? r.longitude : null,
    source: r.datafileName ?? r.dataFileName ?? null,
    extra: Object.entries(r.extraData ?? {}).filter((e): e is [string, string] => Boolean(e[1]?.trim())),
  }));
}

export const onMap = (car: MapCar): car is MapCar & { latitude: number; longitude: number } => car.latitude !== null && car.longitude !== null;

/** "My pins": cars recorded under the user's name. */
export function mineOnly(cars: MapCar[], fullName: string): MapCar[] {
  const me = fullName.trim();
  return me ? cars.filter((c) => c.recorderName?.trim() === me) : [];
}

const contains = (value: string | null, term: string) => Boolean(value && value.toLowerCase().includes(term));

export function filterCars(cars: MapCar[], search: string): MapCar[] {
  const term = search.trim().toLowerCase();
  if (!term) return cars;
  return cars.filter((c) => matchesPlate(c.plate, term) || contains(c.street, term) || contains(c.district, term));
}

/** When a car was recorded: the data file's own text, or a readable date where it holds a machine's. */
export function recordedText(value: string | null): string | null {
  const text = value?.trim();
  if (!text) return null;
  return /^\d{4}-\d{2}-\d{2}T/.test(text) ? formatDateTime(text) : text;
}

/** Where a car stands, to about a metre: cars with the same key share a marker and a distance. */
export const spotKey = (p: Point) => `${p.latitude.toFixed(5)},${p.longitude.toFixed(5)}`;

export type Spot = { key: string; latitude: number; longitude: number; cars: MapCar[] };

/** Cars at the same spot (about a metre apart) share one marker with a count. */
export function groupBySpot(cars: MapCar[]): Spot[] {
  const spots = new Map<string, Spot>();
  for (const car of cars) {
    if (!onMap(car)) continue;
    const key = spotKey(car);
    const spot = spots.get(key);
    if (spot) spot.cars.push(car);
    else spots.set(key, { key, latitude: car.latitude, longitude: car.longitude, cars: [car] });
  }
  return [...spots.values()];
}

export type Point = { latitude: number; longitude: number };

/** Straight-line distance in km (haversine). */
export function straightKm(a: Point, b: Point): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** A rough road estimate from the straight line: roads are about 1.3× longer, driven at ~35 km/h in town. */
export function estimateByLine(a: Point, b: Point): { km: number; minutes: number } {
  const km = straightKm(a, b) * 1.3;
  return { km, minutes: (km / 35) * 60 };
}

export type Distance = { km: number; minutes: number; byRoad: boolean };

/** "2.3 كم • 5 د", with "تقريباً" when it is the straight-line estimate. */
export function formatDistance(d: Distance): string {
  const km = d.km < 10 ? formatNumber(d.km, 1) : formatNumber(Math.round(d.km));
  const minutes = Math.max(1, Math.round(d.minutes));
  return `${km} كم • ${formatNumber(minutes)} د${d.byRoad ? '' : ' (تقريباً)'}`;
}

/** The box [west, south, east, north] that shows every point, with a margin, and never smaller than ~1 km. */
export function fitBounds(points: Point[]): [number, number, number, number] | null {
  if (!points.length) return null;
  const lats = points.map((p) => p.latitude);
  const lngs = points.map((p) => p.longitude);
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const halfLat = Math.max((maxLat - minLat) * 1.3, 0.01) / 2;
  const halfLng = Math.max((maxLng - minLng) * 1.3, 0.01) / 2;
  const [lat, lng] = [(minLat + maxLat) / 2, (minLng + maxLng) / 2];
  return [lng - halfLng, lat - halfLat, lng + halfLng, lat + halfLat];
}

/** The server lets group admins, and users outside any group, upload or delete the map file. */
export const canManageMapFile = (role: string | undefined, inGroup: boolean) => role === 'Admin' || role === 'SuperAdmin' || !inGroup;

export const googleMapsLink = (p: Point) => `https://www.google.com/maps/search/?api=1&query=${p.latitude},${p.longitude}`;
export const navigationLink = (p: Point) => `https://www.google.com/maps/dir/?api=1&destination=${p.latitude},${p.longitude}&travelmode=driving`;
