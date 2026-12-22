// The files and usage of a group, or of an account outside any group (contract 13), the first app's sheet: the rows
// used against the limit, the counts, then the data files and the check files with a download and a share.
import { useState } from 'react';
import { View } from 'react-native';

import { ActionBar, Badge, Button, Card, Choices, EmptyState, ErrorState, InfoChips, LoadingState, Paged, ProgressBar, SearchBox, SectionHeader, StatGrid, StatTile } from '@/components/ui';
import { IMPORT_STATUS_LABELS, quotaInfo, type CheckFile, type DataFile } from '@/features/files/rules';
import { formatDateTime, formatNumber } from '@/lib/format';
import { useTheme, type Tone } from '@/theme';

import type { FilesScope } from './api';
import { useScopeFiles } from './queries';

export type ScopeFile = { kind: 'data-files' | 'check-files'; id: string; fileName: string };

const LEVELS: Record<ReturnType<typeof quotaInfo>['level'], { text: string; tone: Exclude<Tone, 'neutral'> }> = {
  unlimited: { text: 'غير محدود', tone: 'success' },
  ok: { text: 'ضمن الحد المسموح', tone: 'teal' },
  low: { text: 'قريب من الحد', tone: 'warning' },
  full: { text: 'اكتملت السعة', tone: 'danger' },
};

/** Short lists need no search. */
const SEARCH_FROM = 4;

/** `onTake` gets a file to download or share: the sheet has to close before the phone's own menus open. */
export function FilesPanel({ scope, onLimit, onTake }: { scope: FilesScope; onLimit: (current: number | null) => void; onTake: (file: ScopeFile, share: boolean) => void }) {
  const { colors, radius, spacing } = useTheme();
  const files = useScopeFiles(scope);
  const [tab, setTab] = useState<'data' | 'check' | null>(null);
  const [search, setSearch] = useState('');

  if (files.isPending) return <LoadingState label="جارٍ تحميل الملفات والاستهلاك" />;
  if (files.isError) return <ErrorState message={files.error.message} onRetry={() => void files.refetch()} />;

  const { header, items } = files.data.dataFiles;
  const checks = files.data.checkFiles;
  const quota = quotaInfo(header);
  const level = LEVELS[quota.level];
  const shownTab = tab ?? (!items.length && checks.length ? 'check' : 'data');
  const term = search.trim().toLowerCase();
  const matches = (name: string, owner: string) => !term || name.toLowerCase().includes(term) || owner.toLowerCase().includes(term);
  const dataShown = items.filter((f) => matches(f.fileName, f.ownerName));
  const checksShown = checks.filter((f) => matches(f.fileName, f.uploaderName));
  const none = shownTab === 'data' ? !dataShown.length : !checksShown.length;

  return (
    <>
      <View style={{ gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: `${colors[level.tone]}59`, backgroundColor: colors.inset }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
          <Badge text={level.text} tone={level.tone} />
          <Button label="تعديل الحد" icon="tune" size="sm" variant="ghost" onPress={() => onLimit(header.maxRows)} />
        </View>
        <StatGrid>
          <StatTile label="صفوف البيانات" value={header.groupTotalRows} tone={level.tone} />
          <StatTile label="الحد المسموح" value={header.maxRows ?? 'بلا حد'} tone="teal" />
          <StatTile label="المتبقي" value={header.remainingRows ?? 'بلا حد'} tone={quota.level === 'full' ? 'danger' : 'success'} />
          <StatTile label="ملفات البيانات" value={items.length} tone="info" />
          <StatTile label="ملفات التشييك" value={checks.length} tone="violet" />
          <StatTile label="لوحات التشييك" value={checks.reduce((sum, f) => sum + f.totalPlates, 0)} tone="success" />
        </StatGrid>
        {header.maxRows !== null ? <ProgressBar label="نسبة الاستهلاك" fraction={quota.fraction} /> : null}
      </View>

      <Choices<'data' | 'check'>
        role="tab"
        options={[
          ['data', `ملفات البيانات (${formatNumber(items.length)})`],
          ['check', `ملفات التشييك (${formatNumber(checks.length)})`],
        ]}
        value={shownTab}
        onChange={setTab}
      />
      {items.length + checks.length >= SEARCH_FROM ? <SearchBox placeholder="ابحث باسم الملف أو صاحبه" onSearch={setSearch} delayMs={0} /> : null}
      {none ? (
        <EmptyState icon="file-outline" title={term ? 'لا توجد ملفات تطابق البحث' : shownTab === 'data' ? 'لا توجد ملفات بيانات' : 'لا توجد ملفات تشييك'} />
      ) : shownTab === 'data' ? (
        <Paged key={`data|${term}`} items={dataShown} itemLabel="ملف" render={(f) => <DataFileCard key={f.id} file={f} onTake={(share) => onTake({ kind: 'data-files', id: f.id, fileName: f.fileName }, share)} />} />
      ) : (
        <Paged key={`check|${term}`} items={checksShown} itemLabel="ملف" render={(f) => <CheckFileCard key={f.id} file={f} onTake={(share) => onTake({ kind: 'check-files', id: f.id, fileName: f.fileName }, share)} />} />
      )}
    </>
  );
}

function takeActions(name: string, onTake: (share: boolean) => void) {
  return [
    { label: 'تنزيل', accessibilityLabel: `تنزيل ${name}`, icon: 'download-outline', tone: 'info', onPress: () => onTake(false) },
    { label: 'مشاركة', accessibilityLabel: `مشاركة ${name}`, icon: 'share-variant', onPress: () => onTake(true) },
  ] as const;
}

function DataFileCard({ file: f, onTake }: { file: DataFile; onTake: (share: boolean) => void }) {
  const { spacing } = useTheme();
  const ready = f.importStatus === 'Completed';
  return (
    <Card style={{ padding: spacing.md }}>
      <SectionHeader
        plain
        title={f.fileName}
        subtitle={`المالك: ${f.ownerName}`}
        icon={f.requiresPassword ? 'file-lock-outline' : 'file-document-outline'}
        tone="info"
        trailing={<Badge text={IMPORT_STATUS_LABELS[f.importStatus]} tone={ready ? 'success' : f.importStatus === 'Failed' ? 'danger' : 'warning'} />}
      />
      <InfoChips
        items={[
          { icon: 'table-row', text: `${formatNumber(f.rowCount)} صف`, tone: 'info' },
          { icon: f.isActiveForFiltering ? 'check-circle-outline' : 'pause-circle-outline', text: f.isActiveForFiltering ? 'مفعّل للفرز' : 'متوقف عن الفرز', tone: f.isActiveForFiltering ? 'success' : 'neutral' },
          { icon: 'clock-outline', text: formatDateTime(f.createdAt), tone: 'neutral' },
        ]}
      />
      {ready ? <ActionBar actions={[...takeActions(f.fileName, onTake)]} /> : null}
    </Card>
  );
}

function CheckFileCard({ file: f, onTake }: { file: CheckFile; onTake: (share: boolean) => void }) {
  const { spacing } = useTheme();
  return (
    <Card style={{ padding: spacing.md }}>
      <SectionHeader
        plain
        title={f.fileName}
        subtitle={`رفعه: ${f.uploaderName}`}
        icon="text-box-check-outline"
        tone="violet"
        trailing={<Badge text={f.isActive ? 'نشط' : 'غير نشط'} tone={f.isActive ? 'success' : 'default'} />}
      />
      <InfoChips
        items={[
          { icon: 'car', text: `${formatNumber(f.totalPlates)} لوحة`, tone: 'violet' },
          { icon: 'clock-outline', text: formatDateTime(f.createdAt), tone: 'neutral' },
        ]}
      />
      <ActionBar actions={[...takeActions(f.fileName, onTake)]} />
    </Card>
  );
}

/** What the sheet says under its title while the files are open. */
export const FILES_ABOUT = 'ملفات البيانات والتشييك وما استُهلك من السعة';
