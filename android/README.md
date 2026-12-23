# BHBCapp for Android

A small Android app that opens the BHBCapp site full screen, using Chrome underneath (a "Trusted Web Activity"). Because it runs in Chrome, Google sign-in for Drive and Sheets, the microphone, and the live transcript all work as they do in the browser.

- Package: `com.bhbc.bhbcapp`
- Opens: `https://macgonz.github.io/worship-team-planner/` (set in `app/build.gradle`)
- Download: `downloads/BHBCapp-1.2.apk` in this repository, or from the site at `/downloads/BHBCapp-1.2.apk`. It installs over 1.0 and 1.1 and keeps the log-in.
- Notices: from 1.1, notices from the site (new minutes, new surveys) show as BHBCapp's own, with its icon and a dot on the app icon. Android 13 and newer asks once to allow them.

The app shows the live site, so changes to the site reach the app without a new APK. Build a new APK only to change the name, icon, address, bar colors, or version.
- From 1.2, the phone's bars at the top and bottom are light like the app (dark when the phone is in dark mode).

## Install on a phone

1. Open the APK link on the phone and download it.
2. Tap the file. If Android asks, allow installing apps from your browser or file manager.
3. Open **BHBCapp** from the home screen. The phone needs Chrome (most Android phones have it).

## Remove the address bar at the top

Until the site proves it belongs with the app, Android shows a thin address bar at the top of the app. To remove it:

1. On GitHub, create a public repository named exactly `macgonz.github.io`.
2. Add the file `.well-known/assetlinks.json` with the contents of `android/assetlinks.json`, plus an empty file named `.nojekyll` at the top level, so GitHub Pages serves the `.well-known` folder.
3. Turn on GitHub Pages for that repository (Settings, Pages, branch `main`).
4. Check that `https://macgonz.github.io/.well-known/assetlinks.json` opens, then reopen the app.

## Build a new APK

You need JDK 17, Gradle 8.9 or newer, and the Android SDK (platform 35, build-tools 35).

```bash
cd android
echo "sdk.dir=/path/to/android-sdk" > local.properties
export BHBC_KEYSTORE=/path/to/bhbcapp.jks
export BHBC_KEYSTORE_PASSWORD='the keystore password'
gradle assembleRelease
```

The APK is written to `app/build/outputs/apk/release/app-release.apk`. Raise `versionCode` in `app/build.gradle` before each new release.

**Keep `bhbcapp.jks` and its password safe, and out of this repository.** Every update must be signed with the same key, or phones refuse it.
