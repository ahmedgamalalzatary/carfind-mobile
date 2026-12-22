import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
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
  /** A line under the title. */
  subtitle?: string;
  iconTone?: Tone;
  /** false: the content brings its own list and takes care of scrolling. */
  scroll?: boolean;
};

/** A panel that slides up from the bottom; tapping outside or the close button closes it. */
export function Sheet({ visible, title, onClose, children, icon, subtitle, iconTone = 'primary', scroll = true }: SheetProps) {
  const { colors, radius, spacing, shadows } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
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
              backgroundColor: colors.sheet,
              borderColor: colors.border,
              borderTopLeftRadius: radius.xl + 2,
              borderTopRightRadius: radius.xl + 2,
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
            <View style={styles.title}>
              <AppText variant="title" weight="bold" accessibilityRole="header">
                {title}
              </AppText>
              {subtitle ? (
                <AppText variant="caption" color="textMuted">
                  {subtitle}
                </AppText>
              ) : null}
            </View>
            <IconButton icon="close" label="إغلاق" onPress={onClose} />
          </View>
          {scroll ? (
            <ScrollView style={styles.body} contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xs }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {children}
            </ScrollView>
          ) : (
            children
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  panel: { maxHeight: '90%', borderWidth: 1, borderBottomWidth: 0 },
  handle: { alignSelf: 'center', width: 40, height: 4 },
  header: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1 },
  body: { flexGrow: 0, flexShrink: 1 },
});
