# Releasing the Android app

Builds and store submission run on EAS (`eas.json`). Run the CLI as
`npx eas-cli@latest <command>`. Everything below is a one-time setup unless
marked per release.

## Build profiles

| Profile | Output | Use |
|---|---|---|
| `development` | APK with the dev client | Local testing with `npx expo start --dev-client`. Needed for push: Expo Go can't use this app's own Firebase config. |
| `preview` | APK, ARM only | Side-load to testers or share over Telegram. |
| `production` | AAB | Google Play. EAS increments `versionCode` on every build (`appVersionSource: remote`). |

Both release profiles point the app at `https://api.kudosay.amanuel.work` and
`https://kudosay.amanuel.work`
(`EXPO_PUBLIC_API_BASE_URL`, `EXPO_PUBLIC_WEB_BASE_URL`). Without that the app
would call the emulator-only `10.0.2.2`.

Release builds turn on R8 minification and resource shrinking
(`expo-build-properties`). `app.config.js` limits `preview`/`production` to
`arm64-v8a` and `armeabi-v7a`, for the ≤ 25 MB APK budget
(docs/mobile-plan.md §7); Play delivers per-ABI splits of the AAB itself.
The `preview` APK, the website download, stores its native libraries
compressed (`useLegacyPackaging`, set in `app.config.js`): Android unpacks
them once at install, and the download is about half the size. Uncompressed,
they were most of the file. `production` leaves them uncompressed, which is
the better choice for the APKs Play builds from the AAB.

| Build (version 1.0.0) | APK size |
|---|---|
| Every ABI, libraries uncompressed (before) | 97.4 MB |
| ARM only, libraries uncompressed (`preview` before) | ~50 MB |
| **ARM only, compressed (`preview` now)** | **26.5 MB** |
| arm64-v8a only, compressed | 20.2 MB |
| armeabi-v7a only, compressed | 19.3 MB |
| ARM only, compressed, with the map (MapLibre) | 34.1 MB |

The map's native library takes the download over the ≤ 25 MB budget.

## The website download

The app is installed from the website ("Download for Android"), not only
from Play. That file is the `preview` APK: one file for every real phone.

1. Check the size first, without EAS: `scripts/build-android-apk.sh` builds
   the same APK locally (`--per-abi` adds one file per ABI) and prints its
   size and SHA-256. It signs with the debug key, so never publish it. It
   regenerates `android/` with the preview settings (ARM only), so run
   `npx expo prebuild -p android` again before a dev build for an x86_64
   emulator.
2. Build the real one: `npx eas-cli@latest build -p android --profile preview`,
   and download the APK from the build page.
3. Publish it at a stable public HTTPS address, for example as an asset on a
   public GitHub release or in a public storage bucket, named
   `kudosay-<version>-android.apk`.
4. On Render, set `APP_ANDROID_DOWNLOAD_URL` to that address and
   `APP_ANDROID_DOWNLOAD_SIZE` to the size, rounded (e.g. `27 MB`). The web
   pages show the download only once the URL is set.
5. Optionally, set `APP_ANDROID_STORE_URL` to the same APK address, so the
   app's "Update required" screen opens the new APK. Set it only after
   `APP_ANDROID_DOWNLOAD_URL`: the store URL is also the download link's
   fallback, so on its own it becomes the "Download for Android" target.
   Never point it at the site's own `#download` link, which would make
   that button link to itself.

Every APK must be signed with the same key, forever: Android refuses an
update signed with a different key, and the only way past that is
uninstalling, which loses the user's data. EAS keeps the app's keystore;
build every published APK with EAS, never locally, and keep the keystore
backed up (`eas credentials -p android` → download). If the app later moves
to Play with Play App Signing, people who installed the website APK can't
update from Play; plan that switch before it happens.

## One-time setup

1. **Project:** `eas init`, then `eas build:configure` if prompted. The
   Android package is `work.amanuel.kudosay`. It's permanent once it's on Play.
2. **Push (Firebase):** create an Android app for `work.amanuel.kudosay` in
   Firebase, download `google-services.json`, and store it as an EAS *file*
   environment variable named `GOOGLE_SERVICES_JSON` (visibility: secret)
   for the development, preview and production environments. Don't commit it.
   On the backend, upload the project's service-account key as a Render
   secret file and set `FCM_CREDENTIALS_FILE` (see `../docs/deploy.md`).
3. **Signing and App Links:** run the first `production` build and let EAS
   generate the keystore. Then `eas credentials -p android` → the profile →
   copy **SHA256 Fingerprint** and set it as `ANDROID_CERT_SHA256` on both
   Vercel (then redeploy) and Render: the app opens links from
   `kudosay.amanuel.work` and `adera.amanuel.work`, and each host must vouch
   for it.
   If Play App Signing re-signs the app, also add the *app signing key*
   fingerprint from Play Console → Setup → App integrity (comma-separate
   both). Check it with
   `curl https://kudosay.amanuel.work/.well-known/assetlinks.json`, and the
   same on `adera.amanuel.work`.
4. **Play submission:** create a Google Play service account with release
   permissions and save its key as `mobile/play-service-account.json`
   (gitignored). The first upload of a new app must be done by hand in Play
   Console; `eas submit` works from the second one on.

## Per release

1. Bump `expo.version` in `app.json` (the user-visible version, e.g. `1.1.0`).
   `versionCode` is handled by EAS.
2. `npx eas-cli@latest build -p android --profile production`
3. **Internal testing:** `npx eas-cli@latest submit -p android --profile internal`.
   Test on real devices, especially Amharic rendering and push.
4. **Closed testing** (optional): promote the internal release in Play Console.
5. **Staged production:** `npx eas-cli@latest submit -p android --profile production`
   starts a rollout to **10%** of users (`releaseStatus: inProgress`,
   `rollout: 0.1`). Watch Play Console → Android vitals for crashes and ANRs,
   then raise it in Play Console (for example 25% → 50% → 100%) or halt it.
6. **Version gate:** once enough users are on the new release, retire broken
   old versions with `APP_ANDROID_MIN_VERSION` on Render (plain semver, e.g.
   `1.1.0`). Set `APP_ANDROID_LATEST_VERSION` and `APP_ANDROID_STORE_URL` to
   the Play listing. The store URL also turns on the "Get the app" banner on
   the web pages.

## Before the first public release

- Native-speaker review of the Amharic strings: `src/lib/locales/am.json`
  and `../server/internal/pages/i18n/am.json`. They were drafted without one.
- Check the APK/AAB size from the EAS build page against the 25 MB budget.
  The one-file ARM APK is 26.5 MB at 1.0.0, just over it; one file per ABI
  (19–20 MB each) would fit, at the cost of a second download link.
- Run Lighthouse on `https://kudosay.amanuel.work/t/<a real slug>` on a
  throttled mobile profile (docs/frontend-handoff.md §5).
