// Server data cache (TanStack Query) with defaults that fit the backend.
import { QueryClient, focusManager } from '@tanstack/react-query';
import { AppState, type AppStateStatus } from 'react-native';

import { ApiError } from '@/api/errors';

const MAX_RETRIES = 2;

/** Retry only what may work next time: network trouble, timeouts and 5xx. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= MAX_RETRIES) return false;
  if (!(error instanceof ApiError)) return false;
  if (error.kind === 'network' || error.kind === 'timeout') return true;
  return error.kind === 'http' && (error.status ?? 0) >= 500;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: shouldRetry, staleTime: 30_000, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  });
}

/**
 * Tells TanStack Query when the app comes back to the foreground, so queries that ask for it
 * (permissions, contract 2) are read again. Returns the cleanup.
 */
export function connectAppFocus(): () => void {
  focusManager.setEventListener((setFocused) => {
    const subscription = AppState.addEventListener('change', (state: AppStateStatus) => setFocused(state === 'active'));
    return () => subscription.remove();
  });
  return () => focusManager.setEventListener(() => undefined);
}
