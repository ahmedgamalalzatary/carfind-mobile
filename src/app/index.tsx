// Phase 0 home: shows the design system and the server setting on a real phone. Phase 1 replaces it
// with the splash and login flow.
import { useState } from 'react';
import { View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  EmptyState,
  ProgressBar,
  Screen,
  Sheet,
  TextField,
  useConfirm,
  useToast,
} from '@/components/ui';
import { ServerStatus } from '@/features/foundation/ServerStatus';
import { formatDateTime, formatNumber } from '@/lib/format';
import { useSettings, type ThemePreference } from '@/stores/settings';
import { useTheme } from '@/theme';

const THEMES: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'حسب الجهاز' },
  { value: 'light', label: 'فاتح' },
  { value: 'dark', label: 'داكن' },
];

export default function FoundationScreen() {
  const { spacing } = useTheme();
  const toast = useToast();
  const confirm = useConfirm();
  const themePreference = useSettings((s) => s.themePreference);
  const setThemePreference = useSettings((s) => s.setThemePreference);
  const [plate, setPlate] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);

  const askDelete = () => {
    void confirm({ title: 'حذف الملف؟', message: 'سيُحذف الملف نهائيًا ولا يمكن التراجع.', confirmLabel: 'حذف', destructive: true }).then(
      (yes) => toast.show(yes ? 'تم الحذف' : 'لم يُحذف شيء', yes ? 'success' : 'info'),
    );
  };

  return (
    <Screen>
      <View style={{ gap: spacing.xs }}>
        <AppText variant="headline" weight="bold" accessibilityRole="header">
          CarFind
        </AppText>
        <AppText color="textMuted">المرحلة 0: الأساس. هذه الشاشة مؤقتة لفحص التصميم والاتصال.</AppText>
      </View>

      <ServerStatus />

      <Card>
        <AppText variant="title" weight="bold">
          المظهر
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {THEMES.map((t) => (
            <Button
              key={t.value}
              label={t.label}
              size="sm"
              variant={themePreference === t.value ? 'primary' : 'secondary'}
              onPress={() => setThemePreference(t.value)}
            />
          ))}
        </View>
      </Card>

      <Card>
        <AppText variant="title" weight="bold">
          التنسيقات
        </AppText>
        <AppText>{formatDateTime(new Date())}</AppText>
        <AppText>{formatNumber(1234567)}</AppText>
      </Card>

      <Card>
        <AppText variant="title" weight="bold">
          المكوّنات
        </AppText>
        <TextField label="رقم اللوحة" value={plate} onChangeText={setPlate} placeholder="أ ب ج 1234" hint="حروف ثم أرقام" />
        <TextField label="كلمة المرور" value="" secure />
        <ProgressBar label="رفع ملف" fraction={0.42} detail="21 م.ب من 50 م.ب" onCancel={() => toast.show('تم إلغاء الرفع')} />
        <View style={{ gap: spacing.sm }}>
          <Button label="رسالة نجاح" onPress={() => toast.show('تم الحفظ', 'success')} />
          <Button label="لوحة سفلية" variant="secondary" onPress={() => setSheetOpen(true)} />
          <Button label="حذف (مع تأكيد)" variant="danger" onPress={askDelete} />
          <Button label="جارٍ الحفظ" loading />
        </View>
      </Card>

      <Card tone="danger">
        <AppText weight="bold" color="danger">
          مطلوبة
        </AppText>
        <AppText>ا ب ج 1234</AppText>
      </Card>
      <Card tone="success">
        <AppText weight="bold" color="success">
          سليمة
        </AppText>
        <AppText>د هـ و 5678</AppText>
      </Card>

      <EmptyState title="لا توجد ملفات" hint="ارفع أول ملف من زر الإضافة" />

      <Sheet visible={sheetOpen} title="خيارات" onClose={() => setSheetOpen(false)}>
        <AppText color="textMuted">محتوى اللوحة السفلية.</AppText>
      </Sheet>
    </Screen>
  );
}
