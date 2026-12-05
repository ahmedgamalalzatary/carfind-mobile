import { router } from 'expo-router';

import { ChangePasswordScreen } from '@/features/auth/ChangePasswordScreen';

export default function ChangePassword() {
  return <ChangePasswordScreen onDone={() => router.back()} />;
}
