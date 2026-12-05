// The start route: sends the user to their role's home, or to login (contract 3).
import { Redirect } from 'expo-router';

import { HOME_BY_ROLE } from '@/features/auth/types';
import { useSession } from '@/stores/session';

export default function Start() {
  const role = useSession((s) => s.session?.user.role);
  return <Redirect href={role ? HOME_BY_ROLE[role] : '/login'} />;
}
