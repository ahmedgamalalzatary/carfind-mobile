// Convert to data file (contracts 5 and 6): every plate not converted before (live checks, or the
// recording archive) goes into a new data file or one the user may edit.
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Button, Card, Sheet, TextField, useToast } from '@/components/ui';
import { useMyPermissions } from '@/features/auth/queries';
import { fileKeys, useDataFiles } from '@/features/files/queries';
import { dataFileAccess } from '@/features/files/rules';
import { formatNumber } from '@/lib/format';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { convertToDataFile, type ConvertResult, type ConvertTarget } from './api';
import { convertDefaultName } from './rules';

/** The server's "nothing new" reply, in plain Arabic. */
function convertMessage(error: unknown): string {
  const apiError = toApiError(error);
  if (/مفيش صفوف جديدة/.test(apiError.serverMessage ?? '')) return 'لا توجد لوحات جديدة لم تُحوَّل من قبل.';
  return apiError.message;
}

const LIVE_CHECK_ABOUT = 'تُضاف كل لوحات التشييك التي لم تُحوَّل من قبل، ليبحث فيها الفرز.';

export function ConvertSheet({
  visible,
  onClose,
  about = LIVE_CHECK_ABOUT,
  defaultName = convertDefaultName,
  convert = (target) => convertToDataFile(api(), target),
}: {
  visible: boolean;
  onClose: () => void;
  about?: string;
  defaultName?: () => string;
  convert?: (target: ConvertTarget) => Promise<ConvertResult>;
}) {
  const { colors, radius, spacing } = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const user = useSession((s) => s.session?.user);
  const permissions = useMyPermissions();
  const files = useDataFiles();
  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [name, setName] = useState(defaultName);
  const [fileId, setFileId] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const canCreate = user?.role !== 'User' || Boolean(permissions.data?.canUploadDataFiles);
  const targets = (files.data?.items ?? []).filter(
    (f) => f.importStatus === 'Completed' && user && dataFileAccess(f, user, permissions.data).canManage,
  );
  const effectiveMode = canCreate ? mode : 'existing';

  const submit = async () => {
    setProblem(null);
    if (effectiveMode === 'new' && !name.trim()) return setProblem('أدخل اسم ملف البيانات.');
    if (effectiveMode === 'existing' && !fileId) return setProblem('اختر ملف البيانات.');
    setBusy(true);
    try {
      const result = await convert(
        effectiveMode === 'new' ? { newDataFileName: name.trim() } : { existingDataFileId: fileId! },
      );
      toast.show(`أُضيفت ${formatNumber(result.appendedCount)} لوحة إلى ملف البيانات.`, 'success');
      void queryClient.invalidateQueries({ queryKey: fileKeys.dataFiles });
      onClose();
    } catch (error) {
      setProblem(convertMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const choice = (selected: boolean) => ({
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: selected ? colors.primary : colors.border,
    backgroundColor: selected ? colors.primarySoft : colors.surface,
  });

  return (
    <Sheet visible={visible} title="تحويل إلى ملف بيانات" onClose={onClose}>
      <View style={{ gap: spacing.md }}>
        <AppText color="textMuted">{about}</AppText>
        <View accessibilityRole="radiogroup" style={{ gap: spacing.sm }}>
          {canCreate ? (
            <Pressable accessibilityRole="radio" accessibilityState={{ checked: effectiveMode === 'new' }} onPress={() => setMode('new')} style={choice(effectiveMode === 'new')}>
              <AppText weight="bold">ملف بيانات جديد</AppText>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: effectiveMode === 'existing' }}
            onPress={() => setMode('existing')}
            style={choice(effectiveMode === 'existing')}
          >
            <AppText weight="bold">إضافة إلى ملف موجود</AppText>
          </Pressable>
        </View>

        {effectiveMode === 'new' ? (
          <TextField label="اسم الملف الجديد" value={name} onChangeText={setName} />
        ) : targets.length ? (
          <View style={{ gap: spacing.xs }}>
            {targets.map((f) => (
              <Button
                key={f.id}
                label={`${f.fileName} (${formatNumber(f.rowCount)})`}
                variant={fileId === f.id ? 'primary' : 'secondary'}
                size="sm"
                onPress={() => setFileId(f.id)}
              />
            ))}
          </View>
        ) : (
          <AppText color="textMuted">لا توجد ملفات بيانات يمكنك الإضافة إليها.</AppText>
        )}

        {problem ? (
          <Card tone="danger" accessibilityRole="alert">
            <AppText>{problem}</AppText>
          </Card>
        ) : null}
        <Button label="تحويل" onPress={() => void submit()} loading={busy} fullWidth />
      </View>
    </Sheet>
  );
}
