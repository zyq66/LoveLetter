#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
KEYSTORE="$ROOT_DIR/credentials/loveletter-release.jks"
KEY_ALIAS="loveletter"
KEYCHAIN_SERVICE="LoveLetter Android Release Signing"

if [[ ! -f "$KEYSTORE" ]]; then
  echo "Release keystore is missing. Run: npm run signing:setup" >&2
  exit 1
fi

if [[ -z "${LOVELETTER_SIGNING_PASSWORD:-}" ]] && [[ "$(uname -s)" == "Darwin" ]]; then
  LOVELETTER_SIGNING_PASSWORD="$(security find-generic-password -w -a "$USER" -s "$KEYCHAIN_SERVICE" 2>/dev/null || true)"
fi

if [[ -z "${LOVELETTER_SIGNING_PASSWORD:-}" ]]; then
  read -r -s -p "LoveLetter signing recovery password: " LOVELETTER_SIGNING_PASSWORD
  echo
fi

export LOVELETTER_SIGNING_PASSWORD
keytool -list \
  -keystore "$KEYSTORE" \
  -alias "$KEY_ALIAS" \
  -storepass:env LOVELETTER_SIGNING_PASSWORD >/dev/null

export LOVELETTER_RELEASE_STORE_FILE="../credentials/loveletter-release.jks"
export LOVELETTER_RELEASE_STORE_PASSWORD="$LOVELETTER_SIGNING_PASSWORD"
export LOVELETTER_RELEASE_KEY_ALIAS="$KEY_ALIAS"
export LOVELETTER_RELEASE_KEY_PASSWORD="$LOVELETTER_SIGNING_PASSWORD"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"

cd "$ROOT_DIR"
npx expo prebuild --platform android
cd android
./gradlew assembleRelease

echo "APK: $ROOT_DIR/android/app/build/outputs/apk/release/app-release.apk"
