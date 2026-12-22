// The first app's building blocks for pages: trays of actions, strips of numbers, cards that fold,
// filter chips, selectable rows and little info chips.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import { formatNumber } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { toneColors, toneInk, useTheme, type Tone } from '@/theme';

import { AppText } from './AppText';
import { Card, type CardProps } from './Card';
import { Icon, SectionHeader, type IconName } from './Icon';

export type Action = {
  label: string;
  icon: IconName;
  onPress: () => void;
  tone?: Tone;
  disabled?: boolean;
  loading?: boolean;
  /** When the caption is not enough on its own (one per row). */
  accessibilityLabel?: string;
  accessibilityHint?: string;
};

/** A tray of small actions at the foot of a card: a coloured icon over its name. Absent ones are skipped. */
export function ActionBar({ actions }: { actions: (Action | null | false | undefined)[] }) {
  const { colors, radius, spacing } = useTheme();
  const shown = actions.filter((a): a is Action => Boolean(a));
  if (!shown.length) return null;
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.inset,
        padding: spacing.xs,
      }}
    >
      {shown.map((a) => {
        const { strong, soft } = toneColors(colors, a.tone ?? 'primary');
        const off = a.disabled || a.loading;
        return (
          <Pressable
            key={a.label}
            accessibilityRole="button"
            accessibilityLabel={a.accessibilityLabel ?? a.label}
            accessibilityHint={a.accessibilityHint}
            accessibilityState={{ disabled: Boolean(off), busy: Boolean(a.loading) }}
            disabled={off}
            onPress={a.onPress}
            style={({ pressed }) => ({
              flexGrow: 1,
              // Up to five share one row; more go in rows of four.
              flexBasis: shown.length > 5 ? '22%' : 0,
              alignItems: 'center',
              justifyContent: 'center',
              gap: spacing.xxs,
              minHeight: 54,
              paddingVertical: spacing.xs,
              paddingHorizontal: spacing.xxs,
              borderRadius: radius.sm,
              backgroundColor: pressed ? soft : 'transparent',
              opacity: off ? 0.4 : 1,
            })}
          >
            {a.loading ? <ActivityIndicator size="small" color={strong} /> : <MaterialCommunityIcons name={a.icon} size={22} color={strong} />}
            <AppText variant="caption" weight="semibold" color={a.tone === 'danger' ? 'danger' : 'textMuted'} align="center" numberOfLines={2}>
              {a.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Numbers side by side in an inset box, parted by thin lines. Each is read as "label: value". */
export function MetricStrip({ items }: { items: { label: string; value: number; tone?: Tone }[] }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.inset, paddingVertical: spacing.sm }}>
      {items.map((m, i) => (
        <View
          key={m.label}
          accessible
          accessibilityLabel={`${m.label}: ${formatNumber(m.value)}`}
          style={{ flex: 1, alignItems: 'center', paddingHorizontal: spacing.xs, borderStartWidth: i ? 1 : 0, borderStartColor: colors.border }}
        >
          <AppText variant="title" weight="bold" style={{ color: m.tone ? toneColors(colors, m.tone).strong : colors.text }}>
            {formatNumber(m.value)}
          </AppText>
          <AppText variant="caption" color="textMuted" numberOfLines={1} adjustsFontSizeToFit>
            {m.label}
          </AppText>
        </View>
      ))}
    </View>
  );
}

/** A card whose header opens and closes it. The caller keeps the state. */
export function CollapsibleCard({
  title,
  subtitle,
  icon,
  tone = 'primary',
  badge,
  open,
  onToggle,
  children,
  ...card
}: Omit<CardProps, 'tone'> & {
  title: string;
  subtitle?: string;
  icon: IconName;
  tone?: Tone;
  badge?: ReactNode;
  open: boolean;
  onToggle: () => void;
}) {
  const { colors, spacing } = useTheme();
  const { strong } = toneColors(colors, tone);
  return (
    <Card {...card} style={[open ? { borderColor: `${strong}70` } : null, card.style]}>
      <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded: open }} onPress={onToggle} hitSlop={spacing.sm}>
        <SectionHeader
          title={title}
          subtitle={subtitle}
          icon={icon}
          tone={tone}
          trailing={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
              {badge}
              <Icon name={open ? 'chevron-up' : 'chevron-down'} size={24} color="textMuted" />
            </View>
          }
        />
      </Pressable>
      {open ? (
        <>
          <Divider />
          {children}
        </>
      ) : null}
    </Card>
  );
}

export function Divider() {
  const { colors } = useTheme();
  return <View style={{ height: 1, backgroundColor: colors.border }} />;
}

/** Filters in one row that scrolls sideways; the chosen one is green (or its tone) with a tick. */
export function FilterChips<T extends string | number>({
  options,
  value,
  onChange,
  role = 'tab',
  tone,
}: {
  options: readonly { value: T; label: string; count?: number; icon?: IconName }[];
  value: T;
  onChange: (v: T) => void;
  role?: 'tab' | 'radio';
  tone?: Tone;
}) {
  const { spacing } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      accessibilityRole={role === 'tab' ? 'tablist' : 'radiogroup'}
      // A scrolling row shrinks by itself: over a long list the chips would be cut in half.
      style={{ flexGrow: 0, flexShrink: 0 }}
      contentContainerStyle={{ gap: spacing.sm, flexGrow: 1 }}
    >
      {options.map((o) => (
        <Chip
          key={String(o.value)}
          role={role}
          tone={tone}
          label={o.count === undefined ? o.label : `${o.label} (${formatNumber(o.count)})`}
          icon={o.icon}
          selected={o.value === value}
          onPress={() => onChange(o.value)}
        />
      ))}
    </ScrollView>
  );
}

/** One choice: a filter, a column, a bank. */
export function Chip({
  label,
  selected,
  onPress,
  role = 'checkbox',
  icon,
  tone = 'primary',
  accessibilityLabel,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  role?: 'tab' | 'radio' | 'checkbox' | 'button';
  icon?: IconName;
  /** The colour of a chosen chip. */
  tone?: Tone;
  accessibilityLabel?: string;
}) {
  const { colors, radius, spacing } = useTheme();
  const { strong, soft } = toneColors(colors, tone);
  const mark: IconName | undefined = selected ? 'check' : icon;
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={role === 'tab' || role === 'button' ? { selected } : { checked: selected }}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={() => {
        tick.selection();
        onPress();
      }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.xs,
        minHeight: 40,
        paddingHorizontal: spacing.md,
        borderRadius: radius.sm,
        borderWidth: 1.5,
        borderColor: selected ? strong : colors.border,
        backgroundColor: selected ? soft : colors.surface,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      {mark ? <MaterialCommunityIcons name={mark} size={16} color={selected ? strong : colors.textMuted} /> : null}
      <AppText variant="label" weight={selected ? 'bold' : 'semibold'} style={{ color: selected ? toneInk(colors, tone) : colors.textMuted }}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** The square tick of a card or row being selected. */
export function CheckMark({ checked, round = false }: { checked: boolean; round?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: 28,
        height: 28,
        borderRadius: round ? 14 : 8,
        borderWidth: 2,
        borderColor: checked ? colors.primary : colors.textSubtle,
        backgroundColor: checked ? colors.primary : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {checked ? <MaterialCommunityIcons name="check" size={18} color={colors.textOnPrimary} /> : null}
    </View>
  );
}

/** A row to pick from a list (a file, a group, a bank): icon tile, name, a line under it, and a tick. */
export function SelectRow({
  label,
  subtitle,
  icon,
  tone = 'neutral',
  selected,
  onPress,
  role = 'radio',
  accessibilityLabel,
  disabled,
}: {
  label: string;
  subtitle?: string;
  icon: IconName;
  tone?: Tone;
  selected: boolean;
  onPress: () => void;
  role?: 'radio' | 'checkbox' | 'button';
  accessibilityLabel?: string;
  disabled?: boolean;
}) {
  const { colors, radius, spacing } = useTheme();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={role === 'button' ? { disabled } : { checked: selected, disabled }}
      accessibilityLabel={accessibilityLabel ?? label}
      disabled={disabled}
      onPress={() => {
        if (role !== 'button') tick.selection();
        onPress();
      }}
      style={({ pressed }) => ({
        padding: spacing.md,
        borderRadius: radius.md,
        borderWidth: 1.5,
        borderColor: selected ? colors.primary : colors.border,
        backgroundColor: selected ? colors.primarySoft : colors.surface,
        opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
      })}
    >
      <SectionHeader
        plain
        title={label}
        subtitle={subtitle}
        icon={icon}
        tone={selected ? 'primary' : tone}
        trailing={role === 'button' ? <Icon name="chevron-left" color="textSubtle" /> : <CheckMark checked={selected} round={role === 'radio'} />}
      />
    </Pressable>
  );
}

/** A line of facts about a card: place, time, person. Empty ones are skipped. */
export function InfoChips({ items }: { items: { icon: IconName; text: string | null | undefined; tone?: Tone }[] }) {
  const { colors, radius, spacing } = useTheme();
  const shown = items.filter((i) => i.text?.trim());
  if (!shown.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
      {shown.map((i) => (
        <View
          key={`${i.icon}-${i.text}`}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.xs,
            maxWidth: '100%',
            paddingHorizontal: spacing.sm,
            paddingVertical: spacing.xxs + 1,
            borderRadius: radius.sm - 2,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.inset,
          }}
        >
          <MaterialCommunityIcons name={i.icon} size={15} color={toneColors(colors, i.tone ?? 'primary').strong} />
          <AppText variant="caption" weight="semibold" color="textMuted" style={{ flexShrink: 1 }}>
            {i.text}
          </AppText>
        </View>
      ))}
    </View>
  );
}

/** Facts in an inset box, one per line (the first app's details panel). */
export function DetailsBox({ children }: { children: ReactNode }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.inset }}>{children}</View>
  );
}

/** The dashed box that picks a file. */
export function DropZone({ label, hint, icon = 'cloud-upload', onPress, disabled }: { label: string; hint?: string; icon?: IconName; onPress: () => void; disabled?: boolean }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        alignItems: 'center',
        gap: spacing.xs,
        padding: spacing.lg,
        borderRadius: radius.md,
        borderWidth: 1.5,
        borderStyle: 'dashed',
        borderColor: colors.primary,
        backgroundColor: pressed ? colors.primarySoft : colors.inset,
        opacity: disabled ? 0.5 : 1,
      })}
    >
      <Icon name={icon} size={34} color="primary" />
      <AppText weight="bold" align="center">
        {label}
      </AppText>
      {hint ? (
        <AppText variant="caption" color="textMuted" align="center">
          {hint}
        </AppText>
      ) : null}
    </Pressable>
  );
}

/** The bar of a multi-selection: how many, and what to do with them. */
export function SelectionBar({ text, children }: { text: string; children: ReactNode }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View
      style={{
        gap: spacing.sm,
        padding: spacing.md,
        borderRadius: radius.lg,
        borderWidth: 1.5,
        borderColor: `${colors.primary}70`,
        backgroundColor: colors.primarySoft,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <Icon name="check-circle" color="primary" size={18} />
        <AppText variant="label" weight="bold" color="primary">
          {text}
        </AppText>
      </View>
      {children}
    </View>
  );
}

/** A heading between cards: a short green bar, the text, and something at the end. */
export function ListHeading({ title, trailing }: { title: string; trailing?: ReactNode }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <View style={{ width: 4, height: 20, borderRadius: 2, backgroundColor: colors.primary }} />
      <AppText weight="bold" accessibilityRole="header" style={{ flex: 1 }}>
        {title}
      </AppText>
      {trailing}
    </View>
  );
}
