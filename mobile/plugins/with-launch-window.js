// Paints the Android window behind the app with the splash itself: the
// splash colour and the same mark, the same size, in the same place.
//
// Android ends its splash as soon as anything draws. In development builds
// Expo's dev tools draw before the app's code has run, and until it does
// the bare window shows, blank (black in dark mode) between the splash's
// mark and the launch screen's. With the window painted like the splash,
// that gap can't be seen in any build. src/components/launch-screen.tsx
// swaps the window to the plain theme colour once the app is up.
//
// Development builds also pass through Expo's dev launcher on the way in,
// whose window is the default theme's (black in dark mode); in debug builds
// only, it gets the app theme, so that step looks like the splash too.
//
// Over that window, LaunchRing (plugins/android/LaunchRing.kt) turns the
// loading arc from the first frame, before the app's code is running.
const fs = require('fs');
const path = require('path');
const { AndroidConfig, withAndroidStyles, withDangerousMod, withMainActivity } = require('expo/config-plugins');

const DRAWABLE = 'launch_window';
const DEV_LAUNCHER_ACTIVITY = 'expo.modules.devlauncher.launcher.DevLauncherActivity';

function withLaunchWindow(config) {
  config = withDangerousMod(config, [
    'android',
    async (config) => {
      const dir = path.join(config.modRequest.platformProjectRoot, 'app/src/main/res/drawable');
      fs.mkdirSync(dir, { recursive: true });
      // splashscreen_background and splashscreen_logo come from the
      // expo-splash-screen plugin, night variants included. The logo is the
      // splash icon's 288dp canvas with the mark centred at imageWidth, so
      // drawn at its own size it lands exactly where the splash's mark is.
      fs.writeFileSync(
        path.join(dir, `${DRAWABLE}.xml`),
        `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item android:drawable="@color/splashscreen_background" />
  <item>
    <bitmap android:gravity="center" android:src="@drawable/splashscreen_logo" />
  </item>
</layer-list>
`
      );
      const pkg = config.android?.package;
      if (!pkg) throw new Error('with-launch-window: android.package is not set');
      const javaDir = path.join(config.modRequest.platformProjectRoot, 'app/src/main/java', ...pkg.split('.'));
      fs.mkdirSync(javaDir, { recursive: true });
      const ring = fs.readFileSync(path.join(config.modRequest.projectRoot, 'plugins/android/LaunchRing.kt'), 'utf8');
      fs.writeFileSync(path.join(javaDir, 'LaunchRing.kt'), ring.replace('__PACKAGE__', pkg));

      // debugOptimized is the dev launcher's other debug build type.
      for (const variant of ['debug', 'debugOptimized']) {
        const debugManifest = path.join(config.modRequest.platformProjectRoot, `app/src/${variant}/AndroidManifest.xml`);
        if (!fs.existsSync(debugManifest)) continue;
        const xml = fs.readFileSync(debugManifest, 'utf8');
        if (!xml.includes(DEV_LAUNCHER_ACTIVITY)) {
          const activity = `<activity android:name="${DEV_LAUNCHER_ACTIVITY}" android:theme="@style/AppTheme" tools:replace="android:theme" />`;
          const patched = xml.replace(/<application([^>]*?)\s*\/>/, `<application$1>\n        ${activity}\n    </application>`);
          if (patched === xml) throw new Error('with-launch-window: no <application /> in the debug manifest');
          fs.writeFileSync(debugManifest, patched);
        }
      }
      return config;
    },
  ]);
  config = withMainActivity(config, (config) => {
    const call = 'LaunchRing.attach(this)';
    if (!config.modResults.contents.includes(call)) {
      const patched = config.modResults.contents.replace(/(super\.onCreate\([^)]*\))/, `$1\n    ${call}`);
      if (patched === config.modResults.contents) throw new Error('with-launch-window: no super.onCreate in MainActivity');
      config.modResults.contents = patched;
    }
    return config;
  });
  return withAndroidStyles(config, (config) => {
    // Both the app theme and the splash theme the activity starts with:
    // without the latter, coming in from the dev launcher (no system splash
    // on that path) shows the splash theme's default black window first.
    for (const parent of [
      AndroidConfig.Styles.getAppThemeGroup(),
      { name: 'Theme.App.SplashScreen', parent: 'Theme.SplashScreen' },
    ]) {
      config.modResults = AndroidConfig.Styles.assignStylesValue(config.modResults, {
        add: true,
        parent,
        name: 'android:windowBackground',
        value: `@drawable/${DRAWABLE}`,
      });
    }
    // The colour Android fills the screen with while it swaps activities;
    // the dev launcher reopens the app's activity on the way in, and the
    // default is black.
    config.modResults = AndroidConfig.Styles.assignStylesValue(config.modResults, {
      add: true,
      parent: { name: 'Theme.App.SplashScreen', parent: 'Theme.SplashScreen' },
      name: 'android:colorBackground',
      value: '@color/splashscreen_background',
    });
    return config;
  });
}

module.exports = withLaunchWindow;
