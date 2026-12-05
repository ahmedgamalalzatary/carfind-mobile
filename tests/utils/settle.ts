// Lets a screen test end only after its requests, and the renders they cause, have landed. No
// testing-library import here: tests/setup.ts loads this for every test file.
import type { QueryClient } from '@tanstack/react-query';
import { act } from 'react';

let lastClient: QueryClient | null = null;

export function registerQueryClient(client: QueryClient) {
  lastClient = client;
}

const busy = (client: QueryClient) => client.isFetching() + client.isMutating() > 0;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function settleQueries() {
  const client = lastClient;
  lastClient = null;
  if (!client) return;
  for (let waited = 0; busy(client) && waited < 3_000; waited += 25) {
    await act(() => sleep(25));
  }
  await act(() => sleep(100));
}
