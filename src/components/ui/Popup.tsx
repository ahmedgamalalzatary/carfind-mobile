import { useEffect, useState, type ReactNode } from 'react';
import { Animated, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

/** Left, right, left… and still: a found plate asks for a look. */
const SHAKE = [-10, 10, -8, 8, -5, 5, 0];

/**
 * The first app's centred popup for a result to read: a box over the dimmed page that scrolls when it is
 * long, with its buttons fixed under it. `edge` colours and lights the border; `shake` moves it as it opens.
 * With `form` a tap outside keeps it, so nothing typed is lost.
 */
export function Popup({
  onClose,
  edge,
  backdrop,
  shake = false,
  form = false,
  header,
  footer,
  children,
}: {
  onClose: () => void;
  edge?: string;
  backdrop?: string;
  shake?: boolean;
  form?: boolean;
  /** Stays above the scrolling part. */
  header?: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}) {
  const { colors, radius, spacing, shadows } = useTheme();
  const [offset] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!shake) return undefined;
    const move = Animated.sequence(SHAKE.map((toValue) => Animated.timing(offset, { toValue, duration: 75, useNativeDriver: true })));
    move.start();
    return () => move.stop();
  }, [shake, offset]);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg }}>
          <Pressable
            style={[StyleSheet.absoluteFill, { backgroundColor: backdrop ?? colors.backdrop }]}
            onPress={form ? undefined : onClose}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
          <Animated.View
            accessibilityViewIsModal
            style={{
              width: '100%',
              maxWidth: 440,
              maxHeight: '88%',
              gap: spacing.md,
              padding: spacing.xl - spacing.xs,
              borderRadius: radius.xl,
              borderWidth: edge ? 2 : 1,
              borderColor: edge ?? colors.border,
              backgroundColor: colors.surface,
              boxShadow: edge ? `0px 4px 28px 2px ${edge}55` : shadows.float,
              transform: [{ translateX: offset }],
            }}
          >
            {header}
            <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: spacing.md }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {children}
            </ScrollView>
            {footer}
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
