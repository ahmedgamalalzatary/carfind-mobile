import { Fragment } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tick } from '@/lib/haptics';
import { toneColors, useTheme, type Tone } from '@/theme';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { Divider } from './Layout';

export type MenuItem = { label: string; icon: IconName; onPress: () => void; tone?: Tone };

/** iOS shows one popup at a time: this one has to be gone before an action opens the next. */
const CLOSE_MS = Platform.OS === 'ios' ? 450 : 0;

/** Runs `next` (which may open a popup) once the popup being closed is gone. */
export function afterPopup(next: () => void) {
  if (CLOSE_MS) setTimeout(next, CLOSE_MS);
  else next();
}

/**
 * The first app's floating menu at the foot of the screen: one action per row, its icon at the start, and
 * cancel last. Picking one closes the menu first. Absent items are skipped.
 */
export function ActionMenu({
  visible,
  title,
  note,
  items,
  onClose,
}: {
  visible: boolean;
  /** What the actions work on (a plate, a report). */
  title: string;
  /** A line under the title: why something is missing. */
  note?: string;
  items: (MenuItem | null | false | undefined)[];
  onClose: () => void;
}) {
  const { colors, radius, spacing, shadows, touchTarget } = useTheme();
  const insets = useSafeAreaInsets();
  const shown = items.filter((i): i is MenuItem => Boolean(i));
  const row = { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget + 4, paddingHorizontal: spacing.lg } as const;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end', padding: spacing.lg, paddingBottom: spacing.lg + insets.bottom }}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]}
          onPress={onClose}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        />
        <View accessibilityViewIsModal style={{ borderRadius: radius.lg, backgroundColor: colors.sheet, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', boxShadow: shadows.float }}>
          <View style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.md, backgroundColor: colors.surfaceRaised }}>
            <AppText variant="label" weight="bold" align="center" accessibilityRole="header">
              {title}
            </AppText>
            {note ? (
              <AppText variant="caption" color="textMuted" align="center">
                {note}
              </AppText>
            ) : null}
          </View>
          {shown.map((item) => {
            const { strong, soft } = toneColors(colors, item.tone ?? 'neutral');
            return (
              <Fragment key={item.label}>
                <Divider />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                  onPress={() => {
                    tick.selection();
                    onClose();
                    afterPopup(item.onPress);
                  }}
                  style={({ pressed }) => ({ ...row, backgroundColor: pressed ? soft : undefined })}
                >
                  <Icon name={item.icon} size={22} color={item.tone && item.tone !== 'neutral' ? item.tone : 'textMuted'} />
                  <AppText weight="bold" align="center" style={{ flex: 1, color: item.tone ? strong : colors.text }}>
                    {item.label}
                  </AppText>
                  {/* As wide as the icon, so the text sits in the middle of the row. */}
                  <View style={{ width: 22 }} />
                </Pressable>
              </Fragment>
            );
          })}
          <Divider />
          <Pressable accessibilityRole="button" accessibilityLabel="إلغاء" onPress={onClose} style={({ pressed }) => ({ ...row, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
            <AppText color="textMuted">إلغاء</AppText>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
