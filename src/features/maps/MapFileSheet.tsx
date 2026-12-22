// Upload or replace the map file (contract 9): pick an Excel file, choose the sheet when it has several, and
// it is on the map. Only group admins and users without a group may.
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Banner, DropZone, LoadingState, ProgressBar, SectionHeader, SelectRow, Sheet, useToast } from '@/components/ui';
import { pickSpreadsheet, stageForUpload } from '@/features/files/pick';
import { inspectReferralFile } from '@/features/sorting/api';
import type { SheetInfo } from '@/features/sorting/rules';
import { formatDateTime, formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import { uploadMapFile } from './api';
import { mapKeys } from './queries';
import type { UploadedMap } from './rules';

/** The server's limit for a map file. */
const MAX_BYTES = 20_000_000;

export function MapFileSheet({ file, onClose, onUploaded }: { file: UploadedMap | null; onClose: () => void; onUploaded: () => void }) {
  const { colors, radius, spacing } = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [staged, setStaged] = useState<{ uri: string; name: string } | null>(null);
  const [sheets, setSheets] = useState<SheetInfo[] | null>(null);
  const [busy, setBusy] = useState<'reading' | 'uploading' | null>(null);
  const [progress, setProgress] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);

  const close = () => {
    controller.current?.abort();
    onClose();
  };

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
      void queryClient.invalidateQueries({ queryKey: mapKeys.uploaded });
      onUploaded();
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
    setSheets(null);
    if (picked.size !== null && picked.size > MAX_BYTES) return setProblem('ملف الخريطة أكبر من 20 ميجابايت.');
    setBusy('reading');
    setProblem(null);
    try {
      const target = { uri: await stageForUpload(picked, picked.name), name: picked.name };
      setStaged(target);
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

  return (
    <Sheet visible title={file ? 'استبدال ملف الخريطة' : 'رفع ملف خريطة'} subtitle="ملف Excel فيه السيارات ومواقعها" icon="file-marker-outline" iconTone="teal" onClose={close}>
      {file ? (
        <View style={{ padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.inset }}>
          <SectionHeader
            plain
            title={file.fileName}
            subtitle={`${formatNumber(file.rowCount)} سجل • ${formatNumber(file.carCount)} على الخريطة • ${formatDateTime(file.uploadedAt)}`}
            icon="table-large"
          />
        </View>
      ) : null}
      {busy === null ? (
        <DropZone label={staged ? 'اختيار ملف آخر' : 'اختيار ملف إكسل'} hint={file ? 'يحل مكان الملف الحالي. حتى 20 م.ب.' : 'حتى 20 م.ب.'} icon="file-upload-outline" onPress={() => void pick()} />
      ) : null}
      {sheets && staged && busy === null ? (
        <View style={{ gap: spacing.xs }}>
          <AppText variant="label" weight="bold">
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
              onPress={() => void upload(staged, s.index)}
            />
          ))}
        </View>
      ) : null}
      {busy === 'reading' ? <LoadingState label="جارٍ قراءة الملف" /> : null}
      {busy === 'uploading' ? <ProgressBar label="جارٍ رفع ملف الخريطة…" fraction={progress} onCancel={() => controller.current?.abort()} /> : null}
      {problem ? <Banner tone="danger" message={problem} /> : null}
    </Sheet>
  );
}
