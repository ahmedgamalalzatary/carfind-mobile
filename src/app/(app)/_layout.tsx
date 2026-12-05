// The signed-in area (contract 4): each role's tabs, the side menu, the location guard, and the
// pages the menu opens, and the results of recording uploads. A role's tabs are open to that role only.
import { Stack } from 'expo-router';

import { ExportProvider } from '@/features/files/ExportSheet';
import { LocationGuardProvider } from '@/features/location/LocationGuard';
import { ConnectionWatcher } from '@/features/network/network';
import { PushRegistrar } from '@/features/push/PushRegistrar';
import { UploadResults } from '@/features/recording/UploadResults';
import { LocationResponder } from '@/features/team/LocationResponder';
import { DrawerProvider } from '@/features/shell/Drawer';
import { ShellHeader } from '@/features/shell/ShellHeader';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

const PAGE_TITLES: Record<string, string> = {
  profile: 'الملف الشخصي',
  'change-password': 'تغيير كلمة المرور',
  certificates: 'شهادات التأجير',
  guidelines: 'الإرشادات',
  settings: 'الإعدادات',
  'data-files': 'ملفات البيانات',
  'check-files': 'ملفات التشييك',
  'check-history': 'سجل التشييك',
  recordings: 'التسجيلات السابقة',
  'recording-plates': 'لوحات التسجيل',
  'sorting-results': 'نتيجة الفرز',
  'certificate-viewer': 'عرض الشهادة',
};

export default function SignedInLayout() {
  const { colors } = useTheme();
  const role = useSession((s) => s.session?.user.role);

  const page = (name: string, title: string) => (
    <Stack.Screen key={name} name={name} options={{ headerShown: true, title }} />
  );

  return (
    <DrawerProvider>
      <LocationGuardProvider>
        <ExportProvider>
          <ConnectionWatcher />
          <UploadResults />
          <LocationResponder />
          <PushRegistrar />
          <Stack
            screenOptions={{
              headerShown: false,
              header: ({ options }) => <ShellHeader title={options.title ?? ''} back />,
              contentStyle: { backgroundColor: colors.background },
            }}
          >
            <Stack.Protected guard={role === 'User'}>
              <Stack.Screen name="user" />
            </Stack.Protected>
            <Stack.Protected guard={role === 'Admin'}>
              <Stack.Screen name="admin" />
              {page('member-locations', 'مواقع الأعضاء')}
              {page('matched-plates', 'اللوحات المطابقة للمجموعة')}
              {page('admin-overview', 'المشرف والمجموعة')}
            </Stack.Protected>
            <Stack.Protected guard={role === 'SuperAdmin'}>
              <Stack.Screen name="super-admin" />
              {page('account', 'النظام والحساب')}
            </Stack.Protected>
            {Object.entries(PAGE_TITLES).map(([name, title]) => page(name, title))}
          </Stack>
        </ExportProvider>
      </LocationGuardProvider>
    </DrawerProvider>
  );
}
