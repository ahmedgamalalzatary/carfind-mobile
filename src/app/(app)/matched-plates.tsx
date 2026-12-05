import { useLocalSearchParams } from 'expo-router';

import { MatchedPlatesScreen } from '@/features/team/MatchedPlatesScreen';

/** The group's matched plates, or one member's (`userId`, `name`) when opened from the team. */
export default function Page() {
  const { userId, name } = useLocalSearchParams<{ userId?: string; name?: string }>();
  return <MatchedPlatesScreen userId={userId || undefined} name={name || undefined} />;
}
