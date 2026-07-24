# Android release signing

`loveletter-release.jks.enc` is the encrypted backup of the permanent LoveLetter Android signing key. It is safe to keep with the source code only while the recovery password is stored separately.

On a new Mac:

1. Install Node.js, Java and the Android SDK.
2. Clone the repository and run `npm install`.
3. Run `npm run signing:setup` and enter the recovery password.
4. Run `npm run build`.

The setup command decrypts the keystore into the Git-ignored `credentials/` directory and saves the password in macOS Keychain. Never commit the decrypted `.jks` file or the recovery password.

Permanent signing identity:

- Android package: `com.zyq66.loveletter`
- Key alias: `loveletter`
- Certificate SHA-256: `3d72f107ea96ae7ff58e0533f9354e52e9d37b20c390b4e80b70fedc6eeb5586`

Every future APK must use this certificate and a higher Android `versionCode`. Replacing the certificate would require uninstalling the app before installing the replacement.
