// The app's name, in one place (rebrand, 2026-12-26). Read by app.config.ts (the name under the
// icon) and by the screens. Plain values only: app.config.ts runs in Node, outside React Native.
//
// رصد means "spotting, keeping watch": what the app does with plates in the field. The package id
// (com.bittech.carfind) and the link scheme stay as they were, so installed apps still update.

export const BRAND = {
  /** The name under the icon and in the phone's settings. */
  name: 'Rasd',
  /** The Arabic name: screen readers, messages, help text. */
  nameAr: 'رصد',
  /** The Latin wordmark on the splash and login. */
  wordmark: 'RASD',
  /** The English tagline under the wordmark. */
  tagline: 'RECORD • CHECK • LOCATE • SORT',
  /** The Arabic tagline. */
  taglineAr: 'تسجيل • تشييك • موقع • فرز',
} as const;
