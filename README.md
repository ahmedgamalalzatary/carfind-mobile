# Rasd (رصد) mobile

The Rasd field app for Android and iOS: Expo (SDK 58), React Native, TypeScript, pnpm, turbo. It was called
CarFind until 2026-12-26; the repo name, package id (`com.bittech.carfind`) and link scheme keep that name.
What the app does is in [docs/project-contract.md](docs/project-contract.md); the build plan is in
[docs/phases.md](docs/phases.md).

## Run

```sh
pnpm install
cp .env.example .env      # set EXPO_PUBLIC_API_URL to the server's origin
pnpm start                # needs a build with the app's native parts (maps, microphone), not Expo Go
```

## Commands (all through turbo)

| Command | Does |
| --- | --- |
| `pnpm lint` | ESLint, no warnings allowed |
| `pnpm typecheck` | TypeScript, app and tests |
| `pnpm test` | Jest: `tests/unit` (logic) and `tests/ui` (screens, `fetch` faked) |
| `pnpm build` | Bundles the JavaScript for Android and iOS into `dist/` |
| `pnpm check` | All four |

## Builds (GitHub Actions, started by hand)

- **Android APK**: installable test build. Server from the `api_url` input or the `EXPO_PUBLIC_API_URL` variable.
- **Android debug APK**: "Rasd Dev", next to the real app; loads its screens from Metro on a PC over USB
  (the commands are at the top of the workflow file).
- **Android AAB**: signed store bundle, from `main` only; needs the upload key secrets, an https server and the
  real app id.
- **iOS IPA**: unsigned `.xcarchive` and `.ipa`, signed later under the publisher's Apple account.
- **Android launch check / iOS launch check**: open the last build's emulator / simulator copy, keep a screenshot
  and the logs, and fail if the app is not running after a minute.

Optional build secrets (a build without them still works, minus that feature):

- `GOOGLE_SERVICES_JSON_BASE64` (Android) and `GOOGLE_SERVICE_INFO_PLIST_BASE64` (iOS): the Firebase app config of
  the backend's Firebase project, base64-encoded, for push notifications.

CI runs `pnpm check` on every push and pull request. Build logs never print the server address (the repo is
public).
