import { useLocalSearchParams } from 'expo-router';

import { GroupScreen } from '@/features/superadmin/GroupScreen';

/** One group, opened from the super admin's list. */
export default function Page() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <GroupScreen id={id} />;
}
