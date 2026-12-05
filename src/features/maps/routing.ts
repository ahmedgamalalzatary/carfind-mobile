// "Nearest by road" (contract 9): driving distance and time from the user to each car, from the OSRM
// public routing server (free, no key: one table request per 50 cars). When it fails or times out,
// the straight-line estimate is used instead. Only coordinates are sent, never plates.
import { estimateByLine, type Distance, type Point } from './rules';

export const OSRM_URL = 'https://router.project-osrm.org';
const PER_REQUEST = 50;
const TIMEOUT_MS = 8_000;

type Target = Point & { key: string };

const coordinate = (p: Point) => `${p.longitude.toFixed(6)},${p.latitude.toFixed(6)}`;

async function roadTable(origin: Point, targets: Target[], fetchImpl: typeof fetch): Promise<(Distance | null)[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const points = [origin, ...targets].map(coordinate).join(';');
    const response = await fetchImpl(`${OSRM_URL}/table/v1/driving/${points}?sources=0&annotations=distance,duration`, {
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`OSRM ${response.status}`);
    const body = (await response.json()) as { code?: string; distances?: (number | null)[][]; durations?: (number | null)[][] };
    if (body.code !== 'Ok' || !body.distances?.[0] || !body.durations?.[0]) throw new Error('OSRM reply');
    const distances = body.distances[0];
    const durations = body.durations[0];
    return targets.map((_, i) => {
      const meters = distances[i + 1];
      const seconds = durations[i + 1];
      return meters === null || meters === undefined || seconds === null || seconds === undefined
        ? null
        : { km: meters / 1000, minutes: seconds / 60, byRoad: true };
    });
  } finally {
    clearTimeout(timer);
  }
}

/** Distance to every target by key; by road when the server answers, else the straight-line estimate. */
export async function distancesFrom(origin: Point, targets: Target[], fetchImpl: typeof fetch = fetch): Promise<Map<string, Distance>> {
  const result = new Map<string, Distance>();
  for (let i = 0; i < targets.length; i += PER_REQUEST) {
    const chunk = targets.slice(i, i + PER_REQUEST);
    const road = await roadTable(origin, chunk, fetchImpl).catch(() => chunk.map(() => null));
    chunk.forEach((t, j) => result.set(t.key, road[j] ?? { ...estimateByLine(origin, t), byRoad: false }));
  }
  return result;
}
