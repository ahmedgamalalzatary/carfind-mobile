import { useState } from 'react';
import { View } from 'react-native';

import { api } from '@/api';
import { ApiError, toApiError } from '@/api/errors';
import { AppText, Button, Card, SectionHeader } from '@/components/ui';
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

/** Which server this build talks to, and a connection check. */
export function ServerStatus({ read = serverConfig, ping = pingServer }: Props) {
  const { spacing } = useTheme();
  const [state, setState] = useState<{ status: 'idle' | 'checking' | 'up' | 'down'; message?: string }>({ status: 'idle' });

  let origin: string | null = null;
  try {
    origin = read().origin;
  } catch {
    origin = null;
  }

  const check = async () => {
    setState({ status: 'checking' });
    try {
      await ping();
      setState({ status: 'up' });
    } catch (error) {
      setState({ status: 'down', message: error instanceof Error && error.message ? error.message : toApiError(error).message });
    }
  };

  return (
    <Card tone={origin === null || state.status === 'down' ? 'danger' : state.status === 'up' ? 'success' : 'default'}>
      <SectionHeader title="الخادم" icon="server-network" tone="info" />
      {origin === null ? (
        <AppText color="danger">هذه النسخة بلا عنوان خادم. أعد بناءها مع EXPO_PUBLIC_API_URL.</AppText>
      ) : (
        <View style={{ gap: spacing.sm }}>
          <AppText color="textMuted" style={{ writingDirection: 'ltr' }}>
            {origin}
          </AppText>
          <Button label="فحص الاتصال" onPress={check} loading={state.status === 'checking'} variant="secondary" />
          {state.status === 'up' ? <AppText color="success">الخادم يرد.</AppText> : null}
          {state.status === 'down' ? <AppText color="danger">{state.message}</AppText> : null}
        </View>
      )}
    </Card>
  );
}
