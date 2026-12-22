// "Nearest by road" (contract 9): driving distance and time from the user to each car, from the OSRM
// public routing server (free, no key: one table request per 50 cars). When it fails or times out,
// the straight-line estimate is used instead. Only coordinates are sent, never plates.
import { estimateByLine, straightKm, type Distance, type Point } from './rules';
import { userAgent } from './userAgent';

export const OSRM_URL = 'https://router.project-osrm.org';
const PER_REQUEST = 50;
/** Nobody drives to the 201st nearest car first, and the free server asks for few requests. */
const BY_ROAD = 200;
const TIMEOUT_MS = 8_000;

type Target = Point & { key: string };

const coordinate = (p: Point) => `${p.longitude.toFixed(6)},${p.latitude.toFixed(6)}`;

async function roadTable(origin: Point, targets: Target[], fetchImpl: typeof fetch): Promise<(Distance | null)[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const points = [origin, ...targets].map(coordinate).join(';');
    const response = await fetchImpl(`${OSRM_URL}/table/v1/driving/${points}?sources=0&annotations=distance,duration`, {
      headers: { 'User-Agent': userAgent() },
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

/**
 * Distance to every target by key: by road for the nearest ones when the server answers, else the
 * straight-line estimate. After one failure the rest are estimated without asking.
 */
export async function distancesFrom(origin: Point, targets: Target[], fetchImpl: typeof fetch = fetch): Promise<{ distances: Map<string, Distance>; failed: boolean }> {
  const distances = new Map<string, Distance>(targets.map((t) => [t.key, { ...estimateByLine(origin, t), byRoad: false }]));
  const nearest = targets
    .map((target) => ({ target, km: straightKm(origin, target) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, BY_ROAD)
    .map(({ target }) => target);
  for (let i = 0; i < nearest.length; i += PER_REQUEST) {
    const chunk = nearest.slice(i, i + PER_REQUEST);
    try {
      const road = await roadTable(origin, chunk, fetchImpl);
      chunk.forEach((t, j) => {
        const found = road[j];
        if (found) distances.set(t.key, found);
      });
    } catch {
      return { distances, failed: true };
    }
  }
  return { distances, failed: false };
}
