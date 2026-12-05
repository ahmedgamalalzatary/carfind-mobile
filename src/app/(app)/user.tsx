import { router } from 'expo-router';

import { HomePlaceholder } from '@/features/home/HomePlaceholder';

export default function Home() {
  return <HomePlaceholder title="الرئيسية" onChangePassword={() => router.push('/change-password')} />;
}
