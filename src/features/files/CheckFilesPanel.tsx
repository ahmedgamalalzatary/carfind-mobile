// Check files (contract 8.2), the first app's list: the banks' wanted plates. One file is the active reference
// that live checks and check-file sorting compare against. Shown inside the live check page's card and on its
// own page (from sorting); the page around it scrolls.
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { afterPopup, AppText, Badge, Banner, Button, EmptyState, ErrorState, FilterChips, Icon, IconTile, LoadingState, SearchBox, Sheet, StatTile, useConfirm, useToast, type IconName } from '@/components/ui';
import { useMyPermissions } from '@/features/auth/queries';
import { useLiveStore } from '@/features/live/store';
import { exportFileName, MIME } from '@/lib/files';
import { formatDateTime, formatNumber } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { deleteCheckFile, exportCheckFile, toggleCheckFile, uploadCheckFile } from './api';
import { useExport } from './ExportSheet';
import { fileKeys, useCheckFiles } from './queries';
import { ReplaceBankSheet } from './ReplaceBankSheet';
import { activeCheckFile, baseName, CHECK_FILE_RULES, filterCheckFiles, type CheckFile, type CheckFileFilter } from './rules';
import { UploadSheet } from './UploadSheet';

/** Fewer files than this are seen at a glance: no search box. */
const SEARCH_FROM = 4;

type FileActions = {
  toggle: () => void;
  download: () => void;
  share: () => void;
  /** Only the active reference's banks can be replaced (server rule). */
  replaceBank: (() => void) | null;
  remove: () => void;
};

export function CheckFilesPanel() {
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
  const [sheet, setSheet] = useState<'upload' | 'replace' | null>(null);
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const canManage = role === 'SuperAdmin' || role === 'Admin' || Boolean(permissions.data?.canManageCheckFiles);

  if (files.isPending) return <LoadingState label="جارٍ تحميل ملفات التشييك" />;
  if (files.isError) return <ErrorState message={files.error.message} onRetry={() => void files.refetch()} />;

  const all = files.data;
  const active = activeCheckFile(all);
  const searchable = all.length >= SEARCH_FROM;
  const shown = filterCheckFiles(all, searchable ? search : '', filter);
  const details = all.find((f) => f.id === detailsId);
  const count = (of: CheckFileFilter) => filterCheckFiles(all, '', of).length;
  const refresh = () => queryClient.invalidateQueries({ queryKey: fileKeys.checkFiles });
  const checking = () => useLiveStore.getState().status !== 'idle';

  const act = async (file: CheckFile, work: () => Promise<unknown>, done: string) => {
    setBusyId(file.id);
    try {
      await work();
      toast.show(done, 'success');
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    } finally {
      // Also after a refusal: the list goes back to what the server holds.
      await refresh();
      setBusyId(null);
    }
  };

  const toggle = async (file: CheckFile) => {
    tick.light();
    // A running session keeps the file it started with.
    const later = checking() ? ' يبدأ العمل بذلك من الجلسة القادمة.' : '';
    if (file.isActive) {
      const yes = await confirm({
        title: 'إيقاف المرجع النشط؟',
        message: 'لن يكون هناك ملف تشييك نشط، فيتوقف التشييك المباشر وفرز ملف التشييك حتى تفعّل ملفاً آخر.',
        icon: 'pause-circle-outline',
        tone: 'warning',
        confirmLabel: 'إيقاف',
      });
      if (yes) void act(file, () => toggleCheckFile(api(), file.id), `تم إيقاف الملف.${later}`);
    } else {
      void act(file, () => toggleCheckFile(api(), file.id), `أصبح «${file.fileName}» المرجع النشط.${later}`);
    }
  };

  const remove = async (file: CheckFile) => {
    if (file.isActive && checking()) {
      // The server would go on without the list, and call every plate clean.
      toast.show('التشييك المباشر يعمل على هذا الملف الآن. أنهِ الجلسة أولاً.', 'warning');
      return;
    }
    const yes = await confirm({
      title: 'حذف ملف التشييك',
      itemName: file.fileName,
      message: `يُحذف الملف وكل لوحاته (${formatNumber(file.totalPlates)}) نهائياً.${file.isActive ? ' هو المرجع النشط الآن، فيتوقف التشييك حتى تفعّل ملفاً آخر.' : ''}`,
      destructive: true,
    });
    if (yes) void act(file, () => deleteCheckFile(api(), file.id), 'تم حذف الملف.');
  };

  const exportFile = (file: CheckFile, then?: 'share') =>
    startExport(`تنزيل «${file.fileName}»`, exportFileName(baseName(file.fileName), 'xlsx'), (target, signal) => exportCheckFile(api(), file.id, target, signal), MIME.xlsx, then);

  const actionsOf = (file: CheckFile): FileActions => ({
    toggle: () => void toggle(file),
    download: () => exportFile(file),
    share: () => exportFile(file, 'share'),
    replaceBank: file.isActive ? () => setSheet('replace') : null,
    remove: () => void remove(file),
  });

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <StatTile slim label="ملفات البنوك" value={all.length} icon="wallet-outline" tone="info" />
        <StatTile slim label="المرجع النشط" value={active ? 'معتمد' : 'غير محدد'} icon="check-circle-outline" tone={active ? 'primary' : 'warning'} />
        <StatTile slim label="لوحات المطابقة" value={active?.totalPlates ?? 0} icon="format-list-checks" tone="violet" />
      </View>
      {all.length && !active ? <Banner tone="warning" message="لا يوجد ملف تشييك نشط. التشييك المباشر وفرز ملف التشييك لا يعملان حتى تفعّل ملفاً." /> : null}

      {all.length ? (
        <>
          {searchable ? <SearchBox onSearch={setSearch} placeholder="بحث باسم الملف أو من رفعه" /> : null}
          <AppText variant="label" weight="bold" accessibilityRole="header">
            {`الملفات المتاحة (${formatNumber(shown.length)})`}
          </AppText>
          <FilterChips<CheckFileFilter>
            options={[
              { value: 'all', label: 'الكل', count: count('all') },
              { value: 'active', label: 'النشط (المرجع)' },
              { value: 'disabled', label: 'المعطّل', count: count('disabled') },
            ]}
            value={filter}
            onChange={setFilter}
          />
          {shown.length ? (
            shown.map((file) => <CheckFileCard key={file.id} file={file} canManage={canManage} busy={busyId === file.id} actions={actionsOf(file)} onOpen={() => setDetailsId(file.id)} />)
          ) : (
            <EmptyState icon="magnify-close" title="لا توجد نتائج" hint="غيّر البحث أو الفلتر." />
          )}
        </>
      ) : (
        <EmptyState
          icon="format-list-checks"
          title="لا توجد ملفات تشييك"
          hint={canManage ? 'ارفع ملف البنوك (Excel أو CSV) ليصبح المرجع النشط.' : 'يرفع المشرف ملف التشييك لمجموعتك.'}
        />
      )}
      {canManage ? <Button label="رفع ملف جديد" accessibilityLabel="رفع ملف تشييك" icon="file-upload-outline" onPress={() => setSheet('upload')} fullWidth /> : null}

      {details ? <DetailsSheet file={details} canManage={canManage} busy={busyId === details.id} actions={actionsOf(details)} onClose={() => setDetailsId(null)} /> : null}
      <UploadSheet
        visible={sheet === 'upload'}
        title="رفع ملف تشييك"
        subtitle="ملف البنوك المجمّع للوحات المطلوبة. يصبح المرجع النشط بعد رفعه."
        rules={CHECK_FILE_RULES}
        submitLabel="رفع واعتماد ملف التشييك"
        onClose={() => setSheet(null)}
        run={async ({ fileUri, onProgress, signal }) => {
          const created = await uploadCheckFile(api(), { fileUri, onProgress, signal });
          toast.show(`تم رفع «${created.fileName}» (${formatNumber(created.totalPlates)} لوحة) وأصبح المرجع النشط.`, 'success');
          await refresh();
        }}
      />
      <ReplaceBankSheet visible={sheet === 'replace'} onClose={() => setSheet(null)} />
    </View>
  );
}

function CheckFileCard({ file, canManage, busy, actions, onOpen }: { file: CheckFile; canManage: boolean; busy: boolean; actions: FileActions; onOpen: () => void }) {
  const { colors, radius, spacing, shadows } = useTheme();
  return (
    <View
      accessibilityLabel={`ملف تشييك ${file.fileName}`}
      style={{
        gap: spacing.md,
        padding: spacing.md,
        borderRadius: radius.lg,
        borderWidth: file.isActive ? 1.5 : 1,
        borderColor: file.isActive ? `${colors.primary}80` : colors.border,
        backgroundColor: colors.surface,
        boxShadow: shadows.card,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`تفاصيل ${file.fileName}`}
          onPress={() => {
            tick.selection();
            onOpen();
          }}
          style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, opacity: pressed ? 0.7 : 1 })}
        >
          <IconTile name="table-large" tone={file.isActive ? 'primary' : 'neutral'} />
          <AppText weight="bold" numberOfLines={2} style={{ flex: 1 }}>
            {file.fileName}
          </AppText>
        </Pressable>
        <View style={{ alignItems: 'center' }}>
          <Switch
            accessibilityLabel={`المرجع النشط: ${file.fileName}`}
            value={file.isActive}
            onValueChange={actions.toggle}
            disabled={busy}
            trackColor={{ true: colors.primary, false: colors.border }}
            thumbColor={colors.surface}
            ios_backgroundColor={colors.border}
          />
          <AppText variant="caption" weight="semibold" color={file.isActive ? 'primaryText' : 'textMuted'}>
            {file.isActive ? 'مرجع نشط' : 'معطّل'}
          </AppText>
        </View>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}>
        <Badge text={`${formatNumber(file.totalPlates)} لوحة`} />
        <AppText variant="caption" color="textMuted">{`• ${file.uploaderName}`}</AppText>
        <AppText variant="caption" color="textMuted">{`• ${formatDateTime(file.createdAt)}`}</AppText>
        {file.isActive ? (
          <Badge text="المرجع المعتمد" tone="primary" icon="check-circle" />
        ) : (
          <Button label="تعيين كمرجع نشط" size="sm" variant="secondary" disabled={busy} onPress={actions.toggle} />
        )}
      </View>

      {canManage ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          <CardButton label="تنزيل" icon="download-outline" tone="teal" disabled={busy} onPress={actions.download} />
          <CardButton label="مشاركة" icon="share-variant" tone="info" disabled={busy} onPress={actions.share} />
          {actions.replaceBank ? <CardButton label="تحديث بنك" icon="sync-circle" tone="primary" disabled={busy} onPress={actions.replaceBank} /> : null}
          <CardButton label="حذف" icon="trash-can-outline" tone="danger" disabled={busy} onPress={actions.remove} />
        </View>
      ) : null}
    </View>
  );
}

/** Two to a row, each in its own soft colour, as in the first app. */
function CardButton({ label, icon, tone, disabled, onPress }: { label: string; icon: IconName; tone: 'teal' | 'info' | 'primary' | 'danger'; disabled: boolean; onPress: () => void }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        tick.selection();
        onPress();
      }}
      style={({ pressed }) => ({
        flexGrow: 1,
        flexBasis: '40%',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.sm,
        minHeight: 44,
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: `${colors[tone]}59`,
        backgroundColor: colors[`${tone}Soft`],
        opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
      })}
    >
      <Icon name={icon} size={18} color={tone} />
      <AppText variant="label" weight="bold" color={tone === 'primary' ? 'primaryText' : tone}>
        {label}
      </AppText>
    </Pressable>
  );
}

function DetailsSheet({ file, canManage, busy, actions, onClose }: { file: CheckFile; canManage: boolean; busy: boolean; actions: FileActions; onClose: () => void }) {
  const { spacing } = useTheme();
  /** Each action opens something of its own, so this sheet goes first. */
  const then = (next: () => void) => () => {
    onClose();
    afterPopup(next);
  };
  const line = (icon: IconName, label: string, value: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <Icon name={icon} size={18} color="textMuted" />
      <AppText variant="label" color="textMuted">
        {label}
      </AppText>
      <AppText variant="label" weight="bold" style={{ flex: 1, textAlign: 'left' }}>
        {value}
      </AppText>
    </View>
  );
  return (
    <Sheet
      visible
      title={file.fileName}
      subtitle={file.isActive ? 'المرجع المعتمد حالياً للمطابقة' : 'ملف غير نشط'}
      icon="file-document-outline"
      iconTone={file.isActive ? 'primary' : 'neutral'}
      onClose={onClose}
    >
      {line('pound', 'إجمالي اللوحات', `${formatNumber(file.totalPlates)} لوحة`)}
      {line('account-outline', 'رافع الملف', file.uploaderName)}
      {line('calendar-blank-outline', 'وقت الرفع', formatDateTime(file.createdAt))}
      {canManage ? (
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button label="تنزيل (Excel)" icon="download" variant="teal" disabled={busy} onPress={then(actions.download)} style={{ flex: 1, paddingHorizontal: spacing.sm }} />
          <Button label="مشاركة" icon="share-variant" variant="secondary" disabled={busy} onPress={then(actions.share)} style={{ flex: 1, paddingHorizontal: spacing.sm }} />
        </View>
      ) : null}
      <Button
        label={file.isActive ? 'إيقاف كمرجع نشط' : 'تعيين كمرجع نشط للمطابقة'}
        icon={file.isActive ? 'toggle-switch-off-outline' : 'toggle-switch'}
        variant={file.isActive ? 'secondary' : 'primary'}
        disabled={busy}
        onPress={then(actions.toggle)}
        fullWidth
      />
      {canManage && actions.replaceBank ? (
        <Button label="تحديث / استبدال لوحات بنك" icon="sync-circle" variant="secondary" disabled={busy} onPress={then(actions.replaceBank)} fullWidth />
      ) : null}
      {canManage ? <Button label="حذف ملف التشييك" icon="trash-can-outline" variant="dangerOutline" disabled={busy} onPress={then(actions.remove)} fullWidth /> : null}
    </Sheet>
  );
}
