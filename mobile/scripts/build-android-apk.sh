#!/usr/bin/env bash
# Builds, on this machine, the same APK as the EAS `preview` profile: the
# file the website offers as "Download for Android". Use it to check the
# download size before a release, or to test the release build on a device.
#
# The published file itself comes from EAS (`npx eas-cli@latest build -p
# android --profile preview`), because EAS holds the app's signing key and
# every update must be signed with the same key as the first install. This
# script signs with the debug key: never publish its output.
#
# What makes the APK small (see RELEASE.md): only the ARM native code real
# phones use, compressed native libraries (both from app.config.js, for the
# preview profile), R8 minification and resource shrinking.
#
# It regenerates android/ with the preview settings (ARM only). Run
# `npx expo prebuild -p android` again before a dev build for an x86_64
# emulator.
#
# Output: dist/android/kudosay-<version>-android*.apk, each with its size
# and SHA-256.
set -euo pipefail

usage() {
  cat <<'USAGE'
Usage, from mobile/:
  scripts/build-android-apk.sh            the download: ARM, one file
  scripts/build-android-apk.sh --per-abi  also one file per ARM ABI
  scripts/build-android-apk.sh -h         this help
USAGE
}

PER_ABI=0
case "${1:-}" in
  "") ;;
  --per-abi) PER_ABI=1 ;;
  -h | --help) usage; exit 0 ;;
  *) echo "Unknown argument: $1" >&2; usage >&2; exit 2 ;;
esac
[[ $# -le 1 ]] || { echo "Too many arguments" >&2; usage >&2; exit 2; }

cd "$(dirname "$0")/.."

: "${JAVA_HOME:=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}"
if [[ ! -x "$JAVA_HOME/bin/java" ]]; then
  echo "No Java at JAVA_HOME=$JAVA_HOME. Install JDK 17 or set JAVA_HOME." >&2
  exit 1
fi
: "${ANDROID_HOME:=$HOME/Library/Android/sdk}"
# The same settings as eas.json's preview profile.
export EAS_BUILD_PROFILE=preview NODE_ENV=production
: "${EXPO_PUBLIC_API_BASE_URL:=https://api.kudosay.amanuel.work}"
: "${EXPO_PUBLIC_WEB_BASE_URL:=https://kudosay.amanuel.work}"
export JAVA_HOME ANDROID_HOME EXPO_PUBLIC_API_BASE_URL EXPO_PUBLIC_WEB_BASE_URL

VERSION=$(node -p "require('./app.json').expo.version")
OUT=dist/android
mkdir -p "$OUT"

# Regenerate android/ from scratch so app.config.js and the config plugins
# apply, and so no JS bundle from an earlier build is reused: Gradle doesn't
# treat EXPO_PUBLIC_* as inputs, and a stale bundle keeps its old API address.
# Prebuild may rewrite package.json; that change is never wanted, so it's
# put back however the script ends.
cp package.json "$OUT/.package.json.bak"
trap 'mv -f "$OUT/.package.json.bak" package.json' EXIT
echo "Regenerating android/ with the preview settings (ARM only)..."
CI=1 npx expo prebuild --platform android --clean --no-install >/dev/null

build() {
  local archs=$1 file=$OUT/$2
  rm -rf android/app/build
  (cd android && ./gradlew --quiet assembleRelease -PreactNativeArchitectures="$archs" \
    "-Dorg.gradle.jvmargs=-Xmx4g -XX:MaxMetaspaceSize=1g")
  cp android/app/build/outputs/apk/release/app-release.apk "$file"
  local bytes
  bytes=$(wc -c <"$file" | tr -d ' ')
  printf '%s\n  size:   %s MB (%s bytes)\n  sha256: %s\n' "$file" \
    "$(awk "BEGIN { printf \"%.1f\", $bytes / 1048576 }")" "$bytes" \
    "$(shasum -a 256 "$file" | cut -d' ' -f1)"
}

build "armeabi-v7a,arm64-v8a" "kudosay-$VERSION-android.apk"
if [[ $PER_ABI == 1 ]]; then
  build "arm64-v8a" "kudosay-$VERSION-android-arm64-v8a.apk"
  build "armeabi-v7a" "kudosay-$VERSION-android-armeabi-v7a.apk"
fi

echo
echo "Signed with the DEBUG key: for size checks and testing only."
echo "The EAS preview build of the same commit is the same size; publish that one."
echo "android/ now has the preview settings (ARM only): run"
echo "'npx expo prebuild -p android' before a dev build for an x86_64 emulator."
