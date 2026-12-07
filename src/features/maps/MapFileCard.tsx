// The uploaded map file (contract 9): upload or replace it (choosing the sheet when the file has
// several), or delete it. Only group admins and users without a group may.
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { ActionBar, AppText, Banner, Card, ProgressBar, SectionHeader, SelectRow, useConfirm, useToast } from '@/components/ui';
import { pickSpreadsheet, stageForUpload } from '@/features/files/pick';
import { inspectReferralFile } from '@/features/sorting/api';
import type { SheetInfo } from '@/features/sorting/rules';
import { formatDateTime, formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import { deleteMapFile, uploadMapFile } from './api';
import { mapKeys } from './queries';
import type { UploadedMap } from './rules';

/** The server's limit for a map file. */
const MAX_BYTES = 20_000_000;

export function MapFileCard({ file }: { file: UploadedMap | null }) {
  const { spacing } = useTheme();
  const toast = useToast();
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const [staged, setStaged] = useState<{ uri: string; name: string } | null>(null);
  const [sheets, setSheets] = useState<SheetInfo[] | null>(null);
  const [busy, setBusy] = useState<'reading' | 'uploading' | null>(null);
  const [progress, setProgress] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);

  const refresh = () => void queryClient.invalidateQueries({ queryKey: mapKeys.uploaded });

  const upload = async (target: { uri: string; name: string }, sheetIndex: number) => {
    setBusy('uploading');
    setProgress(0);
    setProblem(null);
    controller.current = new AbortController();
    try {
      const result = await uploadMapFile(api(), target.uri, sheetIndex, {
        onProgress: (p) => setProgress(p.fraction),
        signal: controller.current.signal,
      });
      toast.show(`تم رفع ملف الخريطة: ${formatNumber(result.carCount)} سيارة على الخريطة.`, 'success');
      setStaged(null);
      setSheets(null);
      refresh();
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.kind !== 'cancelled') setProblem(apiError.message);
    } finally {
      setBusy(null);
    }
  };

  const pick = async () => {
    const picked = await pickSpreadsheet();
    if (!picked) return;
    if (picked.size !== null && picked.size > MAX_BYTES) return setProblem('ملف الخريطة أكبر من 20 ميجابايت.');
    const target = { uri: await stageForUpload(picked, picked.name), name: picked.name };
    setStaged(target);
    setBusy('reading');
    setProblem(null);
    try {
      const found = (await inspectReferralFile(api(), target.uri, undefined)).sheets;
      setBusy(null);
      // One sheet: no question to ask.
      if (found.length <= 1) await upload(target, found[0]?.index ?? 0);
      else setSheets(found);
    } catch (error) {
      setBusy(null);
      setProblem(toApiError(error).message);
    }
  };

  const remove = () =>
    void confirm({ title: 'حذف ملف الخريطة؟', message: 'تختفي سياراته من مصدر «الملف المرفوع».', confirmLabel: 'حذف', destructive: true }).then(
      async (yes) => {
        if (!yes) return;
        try {
          await deleteMapFile(api());
          toast.show('تم حذف ملف الخريطة.', 'success');
          refresh();
        } catch (error) {
          toast.show(toApiError(error).message, 'error');
        }
      },
    );

  return (
    <Card>
      <SectionHeader
        title="ملف الخريطة"
        subtitle={file ? `${file.fileName} • ${formatNumber(file.rowCount)} صف • ${formatDateTime(file.uploadedAt)}` : 'لا يوجد ملف مرفوع.'}
        icon="file-marker-outline"
        tone="teal"
      />
      {sheets && staged ? (
        <View style={{ gap: spacing.xs }}>
          <AppText variant="label" color="textMuted">
            اختر الورقة التي فيها السيارات
          </AppText>
          {sheets.map((s) => (
            <SelectRow
              key={s.index}
              role="button"
              icon="table-large"
              label={s.name}
              subtitle={`${formatNumber(s.rowCount)} صف`}
              accessibilityLabel={`${s.name} (${formatNumber(s.rowCount)} صف)`}
              selected={false}
              disabled={busy !== null}
              onPress={() => void upload(staged, s.index)}
            />
          ))}
        </View>
      ) : null}
      {busy === 'reading' ? <AppText color="textMuted">جارٍ قراءة الملف…</AppText> : null}
      {busy === 'uploading' ? <ProgressBar label="جارٍ رفع ملف الخريطة…" fraction={progress} onCancel={() => controller.current?.abort()} /> : null}
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <ActionBar
        actions={[
          { label: file ? 'استبدال الملف' : 'رفع ملف', icon: 'cloud-upload-outline', disabled: busy !== null, onPress: () => void pick() },
          file && { label: 'حذف', icon: 'trash-can-outline', tone: 'danger', disabled: busy !== null, onPress: remove },
        ]}
      />
    </Card>
  );
}
