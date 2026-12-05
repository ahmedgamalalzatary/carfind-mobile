import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';

import { ConfirmProvider, ToastProvider } from '@/components/ui';
import { useSettings } from '@/stores/settings';
import { ThemeProvider } from '@/theme';

import { registerQueryClient } from './settle';

/**
 * Renders with the app's providers. Queries do not retry, so error states show at once; gcTime
 * Infinity starts no cleanup timer that would keep Jest alive. The providers are a wrapper, so
 * `rerender` keeps them.
 */
export { settleQueries } from './settle';

export function renderWithProviders(ui: ReactElement, opts: { theme?: 'light' | 'dark' } = {}) {
  useSettings.setState({ themePreference: opts.theme ?? 'light' });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  const Providers = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <ToastProvider>
          <ConfirmProvider>{children}</ConfirmProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
  registerQueryClient(client);
  return render(ui, { wrapper: Providers });
}

/** Like renderWithProviders, plus what the signed-in area adds (file export). */
export function renderSignedIn(ui: ReactElement) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded late so tests can mock its modules first
  const { ExportProvider } = require('@/features/files/ExportSheet') as typeof import('@/features/files/ExportSheet');
  return renderWithProviders(<ExportProvider>{ui}</ExportProvider>);
}
