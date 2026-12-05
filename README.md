# CarFind mobile

The CarFind field app for Android and iOS: Expo (SDK 58), React Native, TypeScript, pnpm, turbo.
What the app does is in [docs/project-contract.md](docs/project-contract.md); the build plan is in
[docs/phases.md](docs/phases.md).

## Run

```sh
pnpm install
cp .env.example .env      # set EXPO_PUBLIC_API_URL to the server's origin
pnpm start                # Expo Go is enough until the native phases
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
- **Android AAB**: signed store bundle, from `main` only; needs the upload key secrets, an https server and the
  real app id.
- **iOS IPA**: unsigned `.xcarchive` and `.ipa`, signed later under the publisher's Apple account.
- **Android launch check / iOS launch check**: open the last build's emulator / simulator copy, keep a screenshot
  and the logs, and fail if the app is not running after a minute.

Optional build secrets (a build without them still works, minus that feature):

- `GOOGLE_MAPS_API_KEY`: Google Maps on Android and iOS (without it Android's map is empty, iOS uses Apple Maps).
- `GOOGLE_SERVICES_JSON_BASE64` (Android) and `GOOGLE_SERVICE_INFO_PLIST_BASE64` (iOS): the Firebase app config of
  the backend's Firebase project, base64-encoded, for push notifications.

CI runs `pnpm check` on every push and pull request. Build logs never print the server address (the repo is
public).
