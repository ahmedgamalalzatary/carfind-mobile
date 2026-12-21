// "لصق اللوحات" (contract 8.3): paste or type plates, one per line or parted by commas. What was read is
// counted and shown before the sort starts from the bar at the foot of the page.
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { AppText, Badge, Banner, Card, Divider, Icon, useToast, type IconName } from '@/components/ui';
import { formatNumber } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { useTheme } from '@/theme';

import { FILTER_TYPES } from './rules';
import type { SortForm } from './useSortForm';

const PREVIEW = 8;

export function PasteCard({ form }: { form: SortForm }) {
  const { colors, radius, spacing, type, fontFamily } = useTheme();
  const toast = useToast();
  const [open, setOpen] = useState(true);
  const count = form.plates.length;
  const edge = count ? `${colors.primary}73` : colors.border;
  const isNew = form.filterType === 'New';

  const paste = async () => {
    tick.selection();
    const text = (await Clipboard.getStringAsync().catch(() => '')).trim();
    if (!text) return toast.show('الحافظة فارغة.', 'info');
    // Added to what is there, so several copies can be gathered.
    form.setPasted(form.pasted.trim() ? `${form.pasted.trim()}\n${text}` : text);
  };

  return (
    <Card style={{ padding: 0, gap: 0, overflow: 'hidden', borderColor: edge, borderWidth: count ? 1.4 : 1 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="لصق اللوحات"
        accessibilityState={{ expanded: open }}
        onPress={() => {
          tick.selection();
          setOpen(!open);
        }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg }}
      >
        <View style={{ width: 40, height: 40, borderRadius: radius.sm + 2, backgroundColor: colors.primaryText, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="clipboard-arrow-left-outline" size={22} color="textOnPrimary" />
        </View>
        <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs }}>
          <AppText weight="bold">لصق اللوحات</AppText>
          <Badge text={FILTER_TYPES.find((f) => f.value === form.filterType)!.label} tone={isNew ? 'info' : 'primary'} />
          {count ? <Badge text={`${formatNumber(count)} لوحة`} tone="success" /> : null}
        </View>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={24} color="textMuted" />
      </Pressable>

      {open ? (
        <>
          <Divider />
          <View style={{ padding: spacing.lg, gap: spacing.md }}>
            <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: edge, backgroundColor: colors.surfaceRaised, overflow: 'hidden' }}>
              <View style={{ flexDirection: 'row', gap: spacing.sm, padding: spacing.sm }}>
                <SmallButton label="لصق" icon="content-paste" tone="primary" onPress={() => void paste()} />
                {form.pasted ? <SmallButton label="مسح" icon="close" tone="danger" onPress={() => form.setPasted('')} /> : null}
              </View>
              <TextInput
                accessibilityLabel="اللوحات"
                value={form.pasted}
                onChangeText={form.setPasted}
                multiline
                placeholder="ألصق أو اكتب اللوحات هنا (سطر لكل لوحة)..."
                placeholderTextColor={colors.textSubtle}
                selectionColor={colors.primary}
                editable={form.starting !== 'paste'}
                style={[
                  type.body,
                  {
                    fontFamily,
                    minHeight: 112,
                    maxHeight: 240,
                    padding: spacing.md,
                    textAlign: 'right',
                    textAlignVertical: 'top',
                    writingDirection: 'rtl',
                    color: colors.text,
                    backgroundColor: colors.input,
                  },
                ]}
              />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm }}>
                <Icon name={count ? 'check-circle' : 'format-list-bulleted'} size={16} color={count ? 'primary' : 'textSubtle'} />
                <AppText variant="caption" weight={count ? 'bold' : 'regular'} color={count ? 'primary' : 'textMuted'} style={{ flex: 1 }}>
                  {count ? `تم رصد ${formatNumber(count)} لوحة جاهزة للفرز` : 'سطر لكل لوحة أو افصل بفواصل'}
                </AppText>
              </View>
            </View>

            {count ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                {form.plates.slice(0, PREVIEW).map((p) => (
                  <Badge key={p} text={p} />
                ))}
                {count > PREVIEW ? <Badge text={`+${formatNumber(count - PREVIEW)} أخرى`} tone="info" /> : null}
              </View>
            ) : null}
            {form.problem?.source === 'paste' ? <Banner tone="danger" message={form.problem.text} /> : null}
          </View>
        </>
      ) : null}
    </Card>
  );
}

function SmallButton({ label, icon, tone, onPress }: { label: string; icon: IconName; tone: 'primary' | 'danger'; onPress: () => void }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} اللوحات`}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.xs + 2,
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: `${colors[tone]}59`,
        backgroundColor: tone === 'danger' ? colors.dangerSoft : colors.primarySoft,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon name={icon} size={16} color={tone} />
      <AppText variant="caption" weight="bold" color={tone}>
        {label}
      </AppText>
    </Pressable>
  );
}
