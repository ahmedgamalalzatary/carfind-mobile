// The smaller parts of the sorting page: the filter type that stays at the top, the check-file button and
// the bar at the foot.
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { AppText, Badge, Card, Icon, useToast, type IconName } from '@/components/ui';
import { useCheckFiles } from '@/features/files/queries';
import { activeCheckFile } from '@/features/files/rules';
import { tick } from '@/lib/haptics';
import { toneColors, toneInk, useTheme } from '@/theme';

import { FILTER_TYPES, type FilterType } from './rules';
import type { SortForm } from './useSortForm';

const FILTER_LOOKS: Record<FilterType, { tone: 'info' | 'primary'; icon: IconName; active: string }> = {
  New: { tone: 'info', icon: 'lightning-bolt', active: 'الفرز الجديد نشط' },
  Full: { tone: 'primary', icon: 'layers', active: 'الفرز الكلي نشط' },
};

export function FilterTypeCard({ value, onChange }: { value: FilterType; onChange: (value: FilterType) => void }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <Card style={{ padding: spacing.md, gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Icon name="tune-variant" size={18} color="primary" />
        <AppText variant="label" weight="bold" accessibilityRole="header" style={{ flex: 1 }}>
          نوع الفرز والمطابقة
        </AppText>
        <Badge text={FILTER_LOOKS[value].active} tone={FILTER_LOOKS[value].tone} />
      </View>
      <View
        accessibilityRole="radiogroup"
        style={{ flexDirection: 'row', gap: spacing.xs, padding: 3, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.inset }}
      >
        {FILTER_TYPES.map((f) => {
          const look = FILTER_LOOKS[f.value];
          const { strong, soft } = toneColors(colors, look.tone);
          const on = f.value === value;
          return (
            <Pressable
              key={f.value}
              accessibilityRole="radio"
              accessibilityLabel={f.label}
              accessibilityHint={f.about}
              accessibilityState={{ checked: on }}
              onPress={() => {
                if (on) return;
                tick.medium();
                onChange(f.value);
              }}
              style={{
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: spacing.sm,
                minHeight: 42,
                borderRadius: radius.sm + 1,
                borderWidth: 1.4,
                borderColor: on ? strong : 'transparent',
                backgroundColor: on ? soft : 'transparent',
              }}
            >
              <Icon name={look.icon} size={18} color={on ? look.tone : 'textMuted'} />
              <AppText variant="label" weight="bold" color={on ? 'text' : 'textMuted'}>
                {f.label}
              </AppText>
              {on ? <Icon name="check-circle" size={17} color={look.tone} /> : null}
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

/** Sorts the plates of the active check file. The server always sorts it in full, so the card says so. */
export function CheckFileSort({ form }: { form: SortForm }) {
  const { colors, radius, spacing, touchTarget } = useTheme();
  const toast = useToast();
  const checkFiles = useCheckFiles();
  const active = checkFiles.data ? activeCheckFile(checkFiles.data) : null;
  const missing = checkFiles.isSuccess && !active;
  const tone = missing ? 'danger' : 'teal';
  const { strong, soft } = toneColors(colors, tone);
  const sorting = form.starting === 'checkFile';
  const why = checkFiles.data?.length ? 'لا يوجد ملف نشط' : 'لا يوجد ملف مرفوع';
  const box = { borderRadius: radius.md, borderWidth: 1.3, borderColor: `${strong}59`, backgroundColor: soft } as const;

  const press = () => {
    tick.medium();
    if (active) void form.startCheckFile();
    else if (missing) toast.show(`${why} للتشييك. ارفع ملفاً أو فعّله من «الملفات».`, 'warning');
  };

  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="فرز على ملف التشييك"
          accessibilityValue={{ text: active?.fileName ?? (missing ? why : undefined) }}
          accessibilityState={{ disabled: form.busy || checkFiles.isPending, busy: sorting }}
          disabled={form.busy || checkFiles.isPending}
          onPress={press}
          style={({ pressed }) => ({
            ...box,
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: spacing.sm,
            minHeight: touchTarget + 4,
            paddingHorizontal: spacing.md,
            opacity: pressed ? 0.75 : form.busy && !sorting ? 0.5 : 1,
          })}
        >
          {sorting ? <ActivityIndicator size="small" color={strong} /> : <Icon name={missing ? 'alert-circle-outline' : 'archive-outline'} size={22} color={tone} />}
          <AppText variant="label" weight="bold" numberOfLines={1} style={{ flexShrink: 1, color: toneInk(colors, tone) }}>
            {sorting ? 'جارٍ فرز ملف التشييك…' : `فرز على ملف التشييك${active ? ` (${active.fileName})` : missing ? ` (${why})` : ''}`}
          </AppText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="ملفات التشييك"
          onPress={() => router.push('/check-files')}
          style={({ pressed }) => ({
            ...box,
            borderColor: `${colors.teal}59`,
            backgroundColor: colors.tealSoft,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.xs,
            paddingHorizontal: spacing.md,
            opacity: pressed ? 0.75 : 1,
          })}
        >
          <Icon name="folder-outline" size={18} color="teal" />
          <AppText variant="caption" weight="bold" color="teal">
            الملفات
          </AppText>
        </Pressable>
      </View>
      <AppText variant="caption" color={form.problem?.source === 'checkFile' || checkFiles.isError ? 'danger' : 'textMuted'} align="center">
        {form.problem?.source === 'checkFile'
          ? form.problem.text
          : checkFiles.isError
            ? checkFiles.error.message
            : 'يُفرز ملف التشييك دائماً فرزاً كلياً.'}
      </AppText>
    </View>
  );
}

type BarProps = {
  /** What the big button would sort now. */
  caption: string;
  label: string;
  locked: boolean;
  disabled: boolean;
  loading: boolean;
  onStart: () => void;
  onCopy: () => void;
  onClear: () => void;
  onDownload: () => void;
  onShare: () => void;
};

/** The first app's bar at the foot: copy, start, clear, download, share. */
export function SortBar({ caption, label, locked, disabled, loading, onStart, onCopy, onClear, onDownload, onShare }: BarProps) {
  const { colors, radius, spacing } = useTheme();
  const off = locked || disabled || loading;
  const ink = off && !loading ? 'textSubtle' : 'textOnPrimary';
  return (
    <View
      style={{
        gap: spacing.sm,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm + 2,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        backgroundColor: colors.surface,
        boxShadow: `0px -3px 12px 0px ${colors.shadow}`,
      }}
    >
      <AppText variant="caption" weight="semibold" color="textMuted" align="center" numberOfLines={1}>
        {caption}
      </AppText>
      <View style={{ flexDirection: 'row', gap: spacing.sm - 2 }}>
        <BarButton icon="content-copy" label="نسخ النتائج" onPress={onCopy} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={locked ? 'غير مصرح بالفرز' : `بدء ${label}`}
          accessibilityState={{ disabled: off, busy: loading }}
          disabled={off}
          onPress={onStart}
          style={({ pressed }) => ({
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: spacing.sm,
            height: 48,
            borderRadius: radius.md,
            backgroundColor: off && !loading ? colors.surfaceRaised : pressed ? colors.primaryPressed : colors.primary,
          })}
        >
          {loading ? (
            <ActivityIndicator color={colors.textOnPrimary} />
          ) : (
            <>
              <AppText weight="heavy" color={ink} numberOfLines={1}>
                {locked ? 'غير مصرح بالفرز' : label}
              </AppText>
              <Icon name={locked ? 'lock-outline' : 'tune-variant'} size={20} color={ink} />
            </>
          )}
        </Pressable>
        <BarButton icon="trash-can-outline" label="مسح واجهة الفرز" tone="danger" onPress={onClear} />
        <BarButton icon="download-outline" label="تنزيل التقرير" onPress={onDownload} />
        <BarButton icon="share-variant" label="مشاركة التقرير" onPress={onShare} />
      </View>
    </View>
  );
}

function BarButton({ icon, label, tone = 'primary', onPress }: { icon: IconName; label: string; tone?: 'primary' | 'danger'; onPress: () => void }) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 44,
        height: 48,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.md,
        borderWidth: 1.5,
        borderColor: tone === 'danger' ? `${colors.danger}66` : colors.primary,
        backgroundColor: tone === 'danger' ? colors.dangerSoft : colors.surface,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Icon name={icon} size={21} color={tone} />
    </Pressable>
  );
}
