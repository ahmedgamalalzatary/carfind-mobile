import { ApiError } from '@/api/errors';
import { shouldRetry } from '@/lib/query';

const http = (status: number) => new ApiError({ kind: 'http', status, message: 'x' });

describe('shouldRetry', () => {
  it('retries network trouble and server errors up to twice', () => {
    expect(shouldRetry(0, new ApiError({ kind: 'network', message: 'x' }))).toBe(true);
    expect(shouldRetry(1, new ApiError({ kind: 'timeout', message: 'x' }))).toBe(true);
    expect(shouldRetry(1, http(503))).toBe(true);
    expect(shouldRetry(2, http(503))).toBe(false);
  });

  it('never retries what will fail again', () => {
    for (const status of [400, 401, 403, 404, 409]) expect(shouldRetry(0, http(status))).toBe(false);
    expect(shouldRetry(0, new ApiError({ kind: 'cancelled', message: 'x' }))).toBe(false);
  });
});
