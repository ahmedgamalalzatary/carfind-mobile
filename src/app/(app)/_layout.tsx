// Signed-in area. Each home is open only to its role (contract 3).
import { Stack } from 'expo-router';

import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

export default function SignedInLayout() {
  const { colors } = useTheme();
  const role = useSession((s) => s.session?.user.role);
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Protected guard={role === 'User'}>
        <Stack.Screen name="user" />
      </Stack.Protected>
      <Stack.Protected guard={role === 'Admin'}>
        <Stack.Screen name="admin" />
      </Stack.Protected>
      <Stack.Protected guard={role === 'SuperAdmin'}>
        <Stack.Screen name="super-admin" />
      </Stack.Protected>
      <Stack.Screen name="change-password" />
    </Stack>
  );
}
