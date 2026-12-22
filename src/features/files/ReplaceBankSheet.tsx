// "تحديث / استبدال لوحات بنك" (contract 8.2): one bank's plates in the active reference are deleted and the
// file's put in their place. The bank is picked from the reference, typed, or read from the file's name; a name
// typed another way is taken for the bank it means, so a bank never ends up in the list twice.
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { api } from '@/api';
import { afterPopup, AppText, Badge, Banner, Button, Chip, DetailsBox, Field, Icon, Popup, StatTile, TextField } from '@/components/ui';
import { formatNumber } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { useTheme } from '@/theme';

import { replaceBankPlates, type ReplaceResult } from './api';
import { fileKeys, useBanks } from './queries';
import { bankInFileName, CHECK_FILE_RULES, knownBank } from './rules';
import { UploadSheet } from './UploadSheet';

export function ReplaceBankSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const banks = useBanks(visible);
  const [bankName, setBankName] = useState('');
  const [result, setResult] = useState<ReplaceResult | null>(null);

  const list = banks.data ?? [];
  const typed = bankName.trim();
  const known = knownBank(typed, list);

  const close = () => {
    setBankName('');
    onClose();
  };

  return (
    <>
      <UploadSheet
        visible={visible}
        title="تحديث / استبدال لوحات بنك"
        subtitle="استبدال لوحات بنك واحد في ملف التشييك النشط"
        icon="sync-circle"
        rules={CHECK_FILE_RULES}
        renameable={false}
        pickLabel="اختيار ملف لوحات البنك"
        submitLabel="بدء تحديث واستبدال اللوحات"
        submitIcon="sync"
        // Until the banks are read, a misspelt name could not be told from a new bank.
        canSubmit={typed.length > 0 && banks.isSuccess}
        onPicked={(file) => {
          const guess = typed ? null : bankInFileName(file.name, list);
          if (guess) setBankName(guess.name);
        }}
        onClose={close}
        before={
          <>
            <Banner tone="info" message="تُحذف لوحات البنك المحدد فقط وتُضاف لوحات الملف مكانها. لا تتأثر باقي البنوك." />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <AppText variant="label" weight="bold">
                اسم البنك / الجهة المستهدفة
              </AppText>
              {list.length ? <Badge text={`${formatNumber(list.length)} بنك مسجل`} tone="primary" /> : null}
            </View>
            <TextField
              label="اسم البنك"
              hideLabel
              icon="bank"
              placeholder="اختر أو اكتب اسم البنك"
              value={bankName}
              onChangeText={setBankName}
              maxLength={150}
              trailing={
                bankName ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="مسح اسم البنك" hitSlop={spacing.md} onPress={() => setBankName('')}>
                    <Icon name="close" color="textMuted" />
                  </Pressable>
                ) : null
              }
            />
            {banks.isError ? <Banner tone="danger" message={banks.error.message} action={{ label: 'إعادة المحاولة', onPress: () => void banks.refetch() }} /> : null}
            {list.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.sm }}>
                {list.map((bank) => (
                  <Chip key={bank.name} role="button" label={`${bank.name} (${formatNumber(bank.plateCount)})`} selected={known?.name === bank.name} onPress={() => setBankName(bank.name)} />
                ))}
              </ScrollView>
            ) : null}
            {typed && banks.isSuccess ? (
              <AppText variant="caption" color={known ? 'textMuted' : 'warning'} accessibilityLiveRegion="polite">
                {known
                  ? `ستُحذف لوحات «${known.name}» الحالية (${formatNumber(known.plateCount)}).`
                  : `«${typed}» غير موجود في الملف النشط: ستُضاف لوحاته كبنك جديد دون حذف شيء.`}
              </AppText>
            ) : null}
          </>
        }
        run={async ({ fileUri, onProgress, signal }) => {
          const done = await replaceBankPlates(api(), { fileUri, bankName: known?.name ?? typed, onProgress, signal });
          tick.heavy();
          setBankName('');
          await queryClient.invalidateQueries({ queryKey: fileKeys.checkFiles });
          afterPopup(() => setResult(done));
        }}
      />
      {result ? <ReplaceResultPopup result={result} onClose={() => setResult(null)} /> : null}
    </>
  );
}

function ReplaceResultPopup({ result, onClose }: { result: ReplaceResult; onClose: () => void }) {
  const { colors, spacing } = useTheme();
  const missing = 'غير موجود';
  return (
    <Popup onClose={onClose} edge={colors.primary} footer={<Button label="تم وإغلاق" accessibilityLabel="تم" onPress={onClose} fullWidth />}>
      <View accessibilityRole="alert" style={{ alignItems: 'center', gap: spacing.sm }}>
        <Icon name="check-circle" size={52} color="primary" />
        <AppText variant="title" weight="bold" align="center">
          تم تحديث لوحات البنك
        </AppText>
        <View style={{ alignItems: 'center' }}>
          <Badge text={result.bankName} tone="primary" icon="bank" />
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <StatTile slim label="لوحات محذوفة" value={result.deletedCount} icon="delete-sweep-outline" tone="danger" />
        <StatTile slim label="لوحات مضافة" value={result.insertedCount} icon="plus-circle-outline" tone="primary" />
        <StatTile slim label="مكررة تُركت" value={result.skippedDuplicateCount} icon="filter-outline" tone="warning" />
      </View>
      <AppText variant="label" weight="bold">
        الأعمدة التي قُرئت من الملف
      </AppText>
      <DetailsBox>
        <Field label="اللوحة" value={result.plateColumn ?? missing} />
        <Field label="نوع المركبة" value={result.vehicleTypeColumn ?? missing} />
        <Field label="الشاصي" value={result.chassisColumn ?? missing} />
      </DetailsBox>
    </Popup>
  );
}
