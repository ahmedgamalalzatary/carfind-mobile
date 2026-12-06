import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme, type Tone } from '@/theme';

import { AppText } from './AppText';
import { IconButton, IconTile, type IconName } from './Icon';

export type SheetProps = {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** An icon tile beside the title. */
  icon?: IconName;
  iconTone?: Tone;
};

/** A panel that slides up from the bottom; tapping outside or the close button closes it. */
export function Sheet({ visible, title, onClose, children, icon, iconTone = 'primary' }: SheetProps) {
  const { colors, radius, spacing, shadows } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.fill}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]}
          onPress={onClose}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.panel,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderTopLeftRadius: radius.xl + 6,
              borderTopRightRadius: radius.xl + 6,
              paddingHorizontal: spacing.lg,
              paddingTop: spacing.sm,
              paddingBottom: spacing.lg + insets.bottom,
              gap: spacing.md,
              boxShadow: shadows.float,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.border, borderRadius: radius.pill }]} />
          <View style={[styles.header, { gap: spacing.md }]}>
            {icon ? <IconTile name={icon} tone={iconTone} /> : null}
            <AppText variant="title" weight="bold" accessibilityRole="header" style={styles.title}>
              {title}
            </AppText>
            <IconButton icon="close" label="إغلاق" onPress={onClose} />
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  panel: { maxHeight: '90%', borderWidth: 1, borderBottomWidth: 0 },
  handle: { alignSelf: 'center', width: 44, height: 5 },
  header: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1 },
});
