// Check files (contract 8.2): the banks' wanted plates. One file is the active reference that live
// checks and check-file sorting compare against.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { FlatList, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { ActionBar, AppText, Badge, Banner, Button, Card, Chip, DropZone, EmptyState, ErrorState, FilterChips, InfoChips, LoadingState, SearchBox, SectionHeader, TextField, ThemedRefreshControl, useConfirm, useToast } from '@/components/ui';
import { useMyPermissions } from '@/features/auth/queries';
import { exportFileName, MIME } from '@/lib/files';
import { formatDateTime, formatNumber } from '@/lib/format';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { deleteCheckFile, exportCheckFile, replaceBankPlates, toggleCheckFile, uploadCheckFile, type ReplaceResult } from './api';
import { useExport } from './ExportSheet';
import { fileKeys, useBanks, useCheckFiles } from './queries';
import { activeCheckFile, baseName, CHECK_FILE_RULES, filterCheckFiles, type CheckFile, type CheckFileFilter } from './rules';
import { UploadSheet } from './UploadSheet';

const FILTERS: { value: CheckFileFilter; label: string }[] = [
  { value: 'all', label: 'الكل' },
  { value: 'active', label: 'النشط' },
  { value: 'disabled', label: 'المتوقف' },
];

export function CheckFilesScreen() {
  const { spacing } = useTheme();
  const toast = useToast();
  const confirm = useConfirm();
  const startExport = useExport();
  const queryClient = useQueryClient();
  const role = useSession((s) => s.session?.user.role);
  const permissions = useMyPermissions();
  const files = useCheckFiles();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<CheckFileFilter>('all');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [bankName, setBankName] = useState('');
  const [replaced, setReplaced] = useState<ReplaceResult | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const canManage = role === 'SuperAdmin' || role === 'Admin' || Boolean(permissions.data?.canManageCheckFiles);
  const banks = useBanks(replaceOpen && canManage);

  const refresh = () => queryClient.invalidateQueries({ queryKey: fileKeys.checkFiles });

  useEffect(() => {
    if (!replaced) return;
    void confirm({
      title: `تم استبدال لوحات ${replaced.bankName}`,
      message: replaceSummary(replaced),
      confirmLabel: 'تم',
      cancelLabel: 'إغلاق',
    }).then(() => setReplaced(null));
  }, [replaced, confirm]);

  if (files.isPending) return <LoadingState />;
  if (files.isError) return <ErrorState message={files.error.message} onRetry={() => void files.refetch()} />;

  const active = activeCheckFile(files.data);
  const shown = filterCheckFiles(files.data, search, filter);

  const act = async (id: string, work: () => Promise<unknown>, done: string) => {
    setBusyId(id);
    try {
      await work();
      toast.show(done, 'success');
      await refresh();
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const toggle = (file: CheckFile) => {
    if (file.isActive) {
      void confirm({
        title: 'إيقاف المرجع النشط؟',
        message: 'لن يكون هناك ملف تشييك نشط، فيتوقف التشييك المباشر وفرز ملف التشييك حتى تفعّل ملفاً آخر.',
        confirmLabel: 'إيقاف',
        destructive: true,
      }).then((yes) => {
        if (yes) void act(file.id, () => toggleCheckFile(api(), file.id), 'تم إيقاف الملف.');
      });
    } else {
      void act(file.id, () => toggleCheckFile(api(), file.id), `أصبح «${file.fileName}» المرجع النشط.`);
    }
  };

  const remove = (file: CheckFile) => {
    void confirm({
      title: 'حذف ملف التشييك؟',
      message: `سيُحذف «${file.fileName}» وكل لوحاته (${formatNumber(file.totalPlates)}) نهائياً.${file.isActive ? ' وهو المرجع النشط الآن.' : ''}`,
      confirmLabel: 'حذف',
      destructive: true,
    }).then((yes) => {
      if (yes) void act(file.id, () => deleteCheckFile(api(), file.id), 'تم حذف الملف.');
    });
  };

  return (
    <>
      <FlatList
        data={shown}
        keyExtractor={(f) => f.id}
        refreshControl={<ThemedRefreshControl refreshing={files.isRefetching} onRefresh={() => void files.refetch()} />}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={{ gap: spacing.md }}>
            {active ? (
              <Banner tone="success" message={`المرجع النشط: ${active.fileName}`} />
            ) : (
              <Banner
                tone="warning"
                message="لا يوجد ملف تشييك نشط. التشييك المباشر وفرز ملف التشييك لا يعملان حتى تفعّل ملفاً أو ترفع واحداً."
              />
            )}
            {canManage ? (
              <View style={{ gap: spacing.sm }}>
                <DropZone label="رفع ملف تشييك" hint="ملف البنوك، Excel أو CSV. يصبح المرجع النشط" onPress={() => setUploadOpen(true)} />
                <Button label="استبدال لوحات بنك" icon="bank-transfer" variant="secondary" onPress={() => setReplaceOpen(true)} disabled={!active} fullWidth />
              </View>
            ) : null}
            <SearchBox onSearch={setSearch} placeholder="بحث باسم الملف أو من رفعه" />
            <FilterChips options={FILTERS} value={filter} onChange={setFilter} />
          </View>
        }
        ListEmptyComponent={
          files.data.length ? (
            <EmptyState title="لا توجد نتائج" hint="غيّر البحث أو الفلتر." />
          ) : (
            <EmptyState
              title="لا توجد ملفات تشييك"
              hint={canManage ? 'ارفع ملف البنوك (Excel أو CSV) ليصبح المرجع النشط.' : 'يرفع المشرف ملف التشييك لمجموعتك.'}
            />
          )
        }
        renderItem={({ item }) => (
          <Card tone={item.isActive ? 'success' : 'default'} accessibilityLabel={`ملف تشييك ${item.fileName}`}>
            <SectionHeader
              title={item.fileName}
              subtitle={`${formatNumber(item.totalPlates)} لوحة`}
              icon="file-check-outline"
              tone={item.isActive ? 'success' : 'neutral'}
              trailing={item.isActive ? <Badge text="المرجع النشط" tone="success" icon="check-circle" /> : <Badge text="متوقف" />}
            />
            <InfoChips
              items={[
                { icon: 'account-outline', text: `رفعه ${item.uploaderName}` },
                { icon: 'clock-outline', text: formatDateTime(item.createdAt), tone: 'neutral' },
              ]}
            />
            <ActionBar
              actions={[
                {
                  label: item.isActive ? 'إيقاف' : 'تعيين كمرجع نشط',
                  icon: item.isActive ? 'pause-circle-outline' : 'check-circle-outline',
                  tone: item.isActive ? 'warning' : 'primary',
                  disabled: busyId === item.id,
                  onPress: () => toggle(item),
                },
                canManage && {
                  label: 'تنزيل',
                  icon: 'download-outline',
                  tone: 'info',
                  disabled: busyId === item.id,
                  onPress: () =>
                    startExport(
                      `تنزيل «${item.fileName}»`,
                      exportFileName(baseName(item.fileName), 'xlsx'),
                      (target, signal) => exportCheckFile(api(), item.id, target, signal),
                      MIME.xlsx,
                    ),
                },
                canManage && { label: 'حذف', icon: 'trash-can-outline', tone: 'danger', disabled: busyId === item.id, onPress: () => remove(item) },
              ]}
            />
          </Card>
        )}
      />

      <UploadSheet
        visible={uploadOpen}
        title="رفع ملف تشييك"
        rules={CHECK_FILE_RULES}
        onClose={() => setUploadOpen(false)}
        run={async ({ fileUri, onProgress, signal }) => {
          const created = await uploadCheckFile(api(), { fileUri, onProgress, signal });
          toast.show(`تم رفع «${created.fileName}» (${formatNumber(created.totalPlates)} لوحة) وأصبح المرجع النشط.`, 'success');
          await refresh();
        }}
      />

      <UploadSheet
        visible={replaceOpen}
        title={active ? `استبدال لوحات بنك في «${active.fileName}»` : 'استبدال لوحات بنك'}
        rules={CHECK_FILE_RULES}
        renameable={false}
        submitLabel="استبدال"
        canSubmit={bankName.trim().length > 0}
        onClose={() => {
          setReplaceOpen(false);
          setBankName('');
        }}
        extra={
          <View style={{ gap: spacing.sm }}>
            <TextField label="اسم البنك" icon="bank-outline" value={bankName} onChangeText={setBankName} hint="اختر من القائمة أو اكتب الاسم." />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              {banks.data?.map((bank) => (
                <Chip
                  key={bank.name}
                  role="button"
                  icon="bank-outline"
                  label={`${bank.name} (${formatNumber(bank.plateCount)})`}
                  selected={bankName.trim() === bank.name}
                  onPress={() => setBankName(bank.name)}
                />
              ))}
            </View>
            <AppText variant="label" color="textMuted">
              تُحذف لوحات هذا البنك من المرجع النشط وتُستبدل بلوحات الملف.
            </AppText>
          </View>
        }
        run={async ({ fileUri, onProgress, signal }) => {
          const result = await replaceBankPlates(api(), { fileUri, bankName, onProgress, signal });
          setReplaced(result);
          setBankName('');
          await refresh();
        }}
      />

    </>
  );
}

/** The result of replacing one bank's plates, for the summary dialog. */
export function replaceSummary(result: ReplaceResult): string {
  const columns = (
    [
      ['اللوحة', result.plateColumn],
      ['نوع المركبة', result.vehicleTypeColumn],
      ['الشاصي', result.chassisColumn],
    ] as const
  )
    .map(([label, column]) => `${label}: ${column ?? 'غير موجود'}`)
    .join('، ');
  return [
    `حُذفت: ${formatNumber(result.deletedCount)}`,
    `أُضيفت: ${formatNumber(result.insertedCount)}`,
    `مكررة تم تخطيها: ${formatNumber(result.skippedDuplicateCount)}`,
    `الأعمدة: ${columns}`,
  ].join('\n');
}
