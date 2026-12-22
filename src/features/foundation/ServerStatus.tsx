// Whether the server answers, as a line of the settings. The first app always wrote "connected"; this
// one asks each time the settings open.
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { api } from '@/api';
import { ApiError, toApiError } from '@/api/errors';
import { AppText, Button, Field } from '@/components/ui';
import { serverConfig, type ServerConfig } from '@/config/env';
import { useTheme } from '@/theme';

/**
 * Reaches the server without a token. The backend has no health route, so any HTTP reply (even
 * 401) proves it is up; only network trouble and timeouts count as down.
 */
export async function pingServer(): Promise<void> {
  try {
    await api().get('/auth/me', { auth: false, timeoutMs: 10_000 });
  } catch (error) {
    if (error instanceof ApiError && error.kind === 'http') return;
    throw error;
  }
}

type Props = {
  read?: () => ServerConfig;
  ping?: () => Promise<void>;
};

type State = { status: 'checking' | 'up' } | { status: 'down'; message: string };

const NO_ADDRESS = 'هذه النسخة بلا عنوان خادم. أعد بناءها مع EXPO_PUBLIC_API_URL.';

function hasAddress(read: () => ServerConfig): boolean {
  try {
    return Boolean(read().origin);
  } catch {
    return false;
  }
}

export function ServerStatus({ read = serverConfig, ping = pingServer }: Props) {
  const { spacing } = useTheme();
  const [state, setState] = useState<State>(() => (hasAddress(read) ? { status: 'checking' } : { status: 'down', message: NO_ADDRESS }));

  const ask = useCallback(
    () =>
      ping().then(
        (): State => ({ status: 'up' }),
        (error: unknown): State => ({ status: 'down', message: error instanceof Error && error.message ? error.message : toApiError(error).message }),
      ),
    [ping],
  );

  const reachable = state.status !== 'down' || state.message !== NO_ADDRESS;
  useEffect(() => {
    if (!reachable) return undefined;
    let shown = true;
    void ask().then((next) => {
      if (shown) setState(next);
    });
    return () => {
      shown = false;
    };
  }, [ask, reachable]);

  const again = () => {
    setState({ status: 'checking' });
    void ask().then(setState);
  };

  return (
    <View style={{ gap: spacing.xs }}>
      <Field
        label="حالة الخادم"
        value={state.status === 'checking' ? 'جارٍ الفحص…' : state.status === 'up' ? 'متصل' : 'غير متصل'}
        color={state.status === 'checking' ? 'textMuted' : state.status === 'up' ? 'success' : 'danger'}
      />
      {state.status === 'down' ? (
        <>
          <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
            {state.message}
          </AppText>
          {reachable ? <Button label="إعادة الفحص" icon="refresh" size="sm" variant="secondary" onPress={again} /> : null}
        </>
      ) : null}
    </View>
  );
}
