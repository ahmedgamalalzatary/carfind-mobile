import { Stack, useLocalSearchParams } from 'expo-router';

import { MatchedPlatesScreen } from '@/features/team/MatchedPlatesScreen';

/** The group's matched plates, or one member's (`userId`, `name`) when opened from the team. */
export default function Page() {
  const { userId, name } = useLocalSearchParams<{ userId?: string; name?: string }>();
  return (
    <>
      {name ? <Stack.Screen options={{ title: `مطابقات: ${name}` }} /> : null}
      <MatchedPlatesScreen userId={userId || undefined} />
    </>
  );
}
