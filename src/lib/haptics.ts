// Small taps under the finger, as in the first app (old-app-shots/FEEL.md): a soft tick for choices,
// tabs and pages, light to heavy for messages, and the delete popup's open / cancel / confirm.
// Never throws: a phone without a motor just stays quiet.
import * as Haptics from 'expo-haptics';

const quiet = () => undefined;

export const tick = {
  /** Choices, tabs, pages, filters, copy, cancel. */
  selection: () => void Haptics.selectionAsync().catch(quiet),
  /** Success messages, back. */
  light: () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(quiet),
  /** Warnings, a popup that asks before deleting. */
  medium: () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(quiet),
  /** Errors, a confirmed delete. */
  heavy: () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(quiet),
};
