// The data half of the sorting page, as in the first app: the data files ("بيانات الفرز"), then "الداتا":
// upload a file, its Excel password, and which data columns show beside each match.
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { api } from '@/api';
import { AppText, Card, Icon, TextField, useToast } from '@/components/ui';
import { useMyPermissions } from '@/features/auth/queries';
import { uploadDataFile } from '@/features/files/api';
import { DataFilesSection } from '@/features/files/DataFilesSection';
import { useDataFileImports } from '@/features/files/imports';
import { fileNameOf } from '@/features/files/pick';
import { useDataFiles } from '@/features/files/queries';
import { DATA_FILE_RULES, quotaInfo } from '@/features/files/rules';
import { UploadSheet } from '@/features/files/UploadSheet';
import { useTheme } from '@/theme';

import { ColumnPicker, type PickerColumn } from './ColumnPicker';
import { PasswordRow } from './PasswordRow';
import type { HistoricalColumn } from './rules';

/** In the first app's order and words; the plate always shows. */
const DATA_COLUMNS: PickerColumn[] = [
  { value: 'plate', label: 'رقم اللوحة', locked: true },
  { value: 'VehicleType', label: 'نوع المركبة' },
  { value: 'District', label: 'الحي' },
  { value: 'Street', label: 'الشارع' },
  { value: 'Location', label: 'الموقع الجغرافي (GPS)' },
  { value: 'RecordedAt', label: 'تاريخ ووقت الرصد' },
  { value: 'Notes', label: 'الملاحظات' },
  { value: 'RecorderName', label: 'اسم الراصد / المسجّل' },
];

export function DataPanel({ columns, onColumnsChange }: { columns: HistoricalColumn[]; onColumnsChange: (columns: HistoricalColumn[]) => void }) {
  const { colors, radius, spacing } = useTheme();
  const toast = useToast();
  const imports = useDataFileImports();
  const files = useDataFiles();
  const canUpload = useMyPermissions().data?.canUploadDataFiles ?? false;
  const full = files.data ? quotaInfo(files.data.header).level === 'full' : false;
  const [filesOpen, setFilesOpen] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [password, setPassword] = useState('');
  const uploadOff = !canUpload || full || imports.waiting !== null;

  return (
    <>
      <DataFilesSection open={filesOpen} onToggle={() => setFilesOpen((o) => !o)} imports={imports} />

      <Card style={{ borderColor: `${colors.primary}59`, borderWidth: 1.5 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Icon name="menu" size={22} color="primary" />
          <AppText weight="bold" accessibilityRole="header">
            الداتا
          </AppText>
        </View>

        <Pressable
          accessibilityRole={canUpload ? 'button' : 'text'}
          accessibilityLabel={canUpload ? 'رفع وتحديث الداتا' : 'قاعدة بيانات الفرز النشطة، وضع القراءة فقط'}
          accessibilityState={canUpload ? { disabled: uploadOff } : undefined}
          disabled={uploadOff}
          onPress={() => setUploadOpen(true)}
          style={({ pressed }) => ({
            alignItems: 'center',
            gap: spacing.xs,
            paddingVertical: spacing.lg,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: pressed ? colors.primarySoft : colors.inset,
            opacity: canUpload && uploadOff ? 0.5 : 1,
          })}
        >
          <Icon name={canUpload ? 'cloud-upload' : 'chart-bar'} size={28} color="primary" />
          <AppText variant="label" weight="bold" color="textMuted">
            {canUpload ? 'رفع وتحديث الداتا' : 'قاعدة بيانات الفرز النشطة'}
          </AppText>
          {canUpload ? null : (
            <AppText variant="caption" color="textSubtle">
              وضع القراءة فقط
            </AppText>
          )}
        </Pressable>

        {canUpload ? (
          <PasswordRow
            label="كلمة مرور ملف البيانات"
            value={password}
            onChange={setPassword}
            onConfirm={() => {
              if (password.trim()) toast.show('ستُستخدم كلمة المرور مع ملف البيانات الذي ترفعه.', 'success');
            }}
          />
        ) : null}

        <ColumnPicker
          title="أعمدة الداتا"
          columns={DATA_COLUMNS}
          selected={columns}
          onChange={(next) => onColumnsChange(next as HistoricalColumn[])}
          open={columnsOpen}
          onToggle={() => setColumnsOpen((o) => !o)}
          note={columns.length ? undefined : 'بدون اختيار تظهر اللوحة ونوع المركبة فقط.'}
        />
      </Card>

      <UploadSheet
        visible={uploadOpen}
        title="رفع ملف بيانات"
        rules={DATA_FILE_RULES}
        onClose={() => setUploadOpen(false)}
        extra={
          <TextField label="كلمة مرور الملف (إن كان محمياً)" value={password} onChangeText={setPassword} secure ltr autoCapitalize="none" />
        }
        run={async ({ fileUri, onProgress, signal }) => {
          const id = await uploadDataFile(api(), { fileUri, password, onProgress, signal });
          imports.watch({ id, kind: 'upload', name: fileNameOf(fileUri) });
          setPassword('');
          setFilesOpen(true);
          await imports.refresh();
        }}
      />
    </>
  );
}
