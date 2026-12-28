import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Animated, StyleSheet, useColorScheme } from 'react-native';

import { AuthProvider, useAuth } from '@/auth/context';
import { LaunchScreen, NATIVE_LAUNCH, useAppReveal } from '@/components/launch-screen';
import { useVersionGate } from '@/features/app-version/queries';
import { UpdateRequiredScreen } from '@/features/app-version/update-required-screen';
import { LanguageChoice } from '@/features/language/language-choice';
import { Colors } from '@/constants/theme';
import { useEthiopicFonts, useLatinFonts } from '@/lib/fonts';
import i18n, { useI18nReady } from '@/lib/i18n';
import { persistOptions, queryClient } from '@/lib/query-client';

// Headers, tab bars and screen backgrounds come from the navigation theme;
// it uses the app's own colours so they match the screens.
const navigationThemes = {
  light: {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      primary: Colors.light.primary,
      background: Colors.light.background,
      card: Colors.light.surface,
      text: Colors.light.text,
      border: Colors.light.border,
      notification: Colors.light.danger,
    },
  },
  dark: {
    ...DarkTheme,
    colors: {
      ...DarkTheme.colors,
      primary: Colors.dark.primary,
      background: Colors.dark.background,
      card: Colors.dark.surface,
      text: Colors.dark.text,
      border: Colors.dark.border,
      notification: Colors.dark.danger,
    },
  },
};

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
      <AuthProvider>
        <ThemeProvider value={colorScheme === 'dark' ? navigationThemes.dark : navigationThemes.light}>
          {/* Android doesn't pick the icon colour from the theme by itself. */}
          <StatusBar style="auto" />
          <AppGate />
        </ThemeProvider>
      </AuthProvider>
    </PersistQueryClientProvider>
  );
}

function AppGate() {
  const { status } = useAuth();
  const versionGate = useVersionGate();
  const i18nReady = useI18nReady();
  // Always called (Rules of Hooks) — these fonts load in the background
  // regardless of locale, but only block startup when they're actually
  // needed (i.e. Amharic is the resolved language), per
  // docs/frontend-handoff.md §7's "load only when locale = am".
  const ethiopicFontsLoaded = useEthiopicFonts();
  const latinFontsLoaded = useLatinFonts();
  const needsEthiopicFonts = i18nReady && i18n.language === 'am';

  // Only what's on the device holds the launch screen. The version check is
  // a network round trip (seconds on a slow connection, more offline), so it
  // runs alongside and swaps in the update screen if and when it says so.
  const fontsReady = i18nReady && latinFontsLoaded && (!needsEthiopicFonts || ethiopicFontsLoaded);
  const ready = status !== 'loading' && fontsReady;
  const reveal = useAppReveal(ready);

  // The app mounts under the launch screen only once its fonts are in:
  // text laid out before then is measured in the narrower system font and
  // keeps that size, so Android cut off the ends of bold labels ("Show
  // places near"). Once mounted it stays, whatever happens to fontsReady.
  const [mountApp, setMountApp] = useState(false);
  if (fontsReady && !mountApp) setMountApp(true);

  return (
    <>
      {/* Mounted under the launch screen while startup finishes (on
          Android, invisible over the native one); screen readers and
          touches mustn't reach it until then. */}
      <Animated.View
        style={[styles.app, { opacity: reveal }]}
        pointerEvents={ready ? 'auto' : 'none'}
        importantForAccessibility={ready ? 'auto' : 'no-hide-descendants'}
        accessibilityElementsHidden={!ready}>
        {ready && versionGate.data?.update_required ? (
          <UpdateRequiredScreen storeUrl={versionGate.data.store_url} />
        ) : (
          <>
            {mountApp ? <RootNavigator /> : null}
            {ready ? <LanguageChoice /> : null}
          </>
        )}
      </Animated.View>
      {NATIVE_LAUNCH ? null : <LaunchScreen ready={ready} />}
    </>
  );
}

function RootNavigator() {
  const { status } = useAuth();

  // Reading is never gated behind auth (docs/mobile-plan.md §6): (app) is
  // always reachable, and only its write screens are protected — see
  // (app)/_layout.tsx. Sign-in opens over whatever the reader was looking at.
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(app)" />
      <Stack.Protected guard={status === 'signedOut'}>
        <Stack.Screen name="(auth)" options={{ presentation: 'modal' }} />
      </Stack.Protected>
    </Stack>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1 },
});
