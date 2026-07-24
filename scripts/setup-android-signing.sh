#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ENCRYPTED_KEYSTORE="$ROOT_DIR/signing/loveletter-release.jks.enc"
KEYSTORE="$ROOT_DIR/credentials/loveletter-release.jks"
KEY_ALIAS="loveletter"
KEYCHAIN_SERVICE="LoveLetter Android Release Signing"

if [[ ! -f "$ENCRYPTED_KEYSTORE" ]]; then
  echo "Missing encrypted signing backup: $ENCRYPTED_KEYSTORE" >&2
  exit 1
fi

if [[ -z "${LOVELETTER_SIGNING_PASSWORD:-}" ]]; then
  read -r -s -p "LoveLetter signing recovery password: " LOVELETTER_SIGNING_PASSWORD
  echo
fi

mkdir -p "$(dirname "$KEYSTORE")"
TEMP_KEYSTORE="$KEYSTORE.tmp"
trap 'rm -f "$TEMP_KEYSTORE"' EXIT

export LOVELETTER_SIGNING_PASSWORD
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 \
  -in "$ENCRYPTED_KEYSTORE" \
  -out "$TEMP_KEYSTORE" \
  -pass env:LOVELETTER_SIGNING_PASSWORD

keytool -list \
  -keystore "$TEMP_KEYSTORE" \
  -alias "$KEY_ALIAS" \
  -storepass:env LOVELETTER_SIGNING_PASSWORD >/dev/null

mv "$TEMP_KEYSTORE" "$KEYSTORE"
chmod 600 "$KEYSTORE"

if [[ "$(uname -s)" == "Darwin" ]]; then
  security add-generic-password -U \
    -a "$USER" \
    -s "$KEYCHAIN_SERVICE" \
    -w "$LOVELETTER_SIGNING_PASSWORD" >/dev/null
fi

echo "LoveLetter release signing is ready."
