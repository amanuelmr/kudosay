import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { BrandMark } from '@/components/brand-mark';
import { useTheme } from '@/hooks/use-theme';

SplashScreen.preventAutoHideAsync();

// Matches imageWidth in app.json's splash config, so the mark doesn't move
// when this takes over from the native splash.
const MARK_SIZE = 88;
// The loading arc circles the mark with this much space between them.
const RING_GAP = 14;
const RING_STROKE = 3;
const RING_SIZE = MARK_SIZE + 2 * (RING_GAP + RING_STROKE);
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
// A quick start never shows the arc; only a wait this long does.
const ARC_DELAY_MS = 450;
const EXIT_MS = 320;

/**
 * On Android the whole launch look is native: the window behind the app is
 * painted like the splash and a native arc turns on it from the first frame
 * (plugins/with-launch-window.js, plugins/android/LaunchRing.kt). The app
 * stays invisible over it until ready (useAppReveal), so there's one arc,
 * not a native one and a copy here to keep in step.
 */
export const NATIVE_LAUNCH = Platform.OS === 'android';

/**
 * The app's opacity on Android: 0 while it starts, so the native launch
 * look shows through, then a fade in over it. Once in, the window goes to
 * the plain theme colour, which also removes the native arc.
 */
export function useAppReveal(ready: boolean) {
  const theme = useTheme();
  const [reveal] = useState(() => new Animated.Value(NATIVE_LAUNCH ? 0 : 1));
  const [shown, setShown] = useState(!NATIVE_LAUNCH);

  useEffect(() => {
    if (!NATIVE_LAUNCH || !ready) return;
    const fadeIn = Animated.timing(reveal, {
      toValue: 1,
      duration: EXIT_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    fadeIn.start(({ finished }) => finished && setShown(true));
    return () => fadeIn.stop();
  }, [ready, reveal]);

  // Also after a dark/light switch: the window is a plain colour, not themed.
  useEffect(() => {
    if (NATIVE_LAUNCH && shown) void SystemUI.setBackgroundColorAsync(theme.background);
  }, [shown, theme.background]);

  return reveal;
}

/**
 * iOS and web (Android's is native, see NATIVE_LAUNCH). Takes over from the
 * native splash with the same mark in the same place,
 * then, if startup takes a moment (sign-in state, language, fonts), circles it
 * with a slow green arc. Once everything is ready, the mark grows slightly
 * and the screen fades into the app.
 */
export function LaunchScreen({ ready }: { ready: boolean }) {
  const theme = useTheme();
  const [gone, setGone] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [spin] = useState(() => new Animated.Value(0));
  const [arc] = useState(() => new Animated.Value(0));
  const [exit] = useState(() => new Animated.Value(0));

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => sub.remove();
  }, []);

  // The arc: fades in after a moment, then turns until startup finishes.
  useEffect(() => {
    if (ready) return;
    if (reduceMotion) {
      // Turned on mid-launch: no arc left frozen half-shown.
      arc.setValue(0);
      return;
    }
    const show = Animated.timing(arc, {
      toValue: 1,
      duration: 300,
      delay: ARC_DELAY_MS,
      useNativeDriver: true,
    });
    const turn = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: true })
    );
    show.start();
    turn.start();
    return () => {
      show.stop();
      turn.stop();
    };
  }, [ready, reduceMotion, arc, spin]);

  useEffect(() => {
    if (!ready) return;
    const out = Animated.timing(exit, {
      toValue: 1,
      duration: reduceMotion ? 150 : EXIT_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    out.start(({ finished }) => finished && setGone(true));
    return () => out.stop();
  }, [ready, reduceMotion, exit]);

  if (gone) return null;

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        styles.screen,
        { backgroundColor: theme.background, opacity: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) },
      ]}
      pointerEvents={ready ? 'none' : 'auto'}
      // Drawn exactly over the native splash, so hiding that is invisible.
      onLayout={() => void SplashScreen.hideAsync()}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Kudosay"
      accessibilityState={{ busy: !ready }}
      accessibilityViewIsModal={!ready}>
      <Animated.View
        style={{
          transform: [{ scale: reduceMotion ? 1 : exit.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) }],
        }}>
        <BrandMark size={MARK_SIZE} color={theme.primary} />
      </Animated.View>
      <Animated.View
        style={[
          styles.ring,
          {
            opacity: Animated.multiply(arc, exit.interpolate({ inputRange: [0, 0.4], outputRange: [1, 0], extrapolate: 'clamp' })),
            transform: [{ rotate }],
          },
        ]}>
        <Svg width={RING_SIZE} height={RING_SIZE}>
          <Circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={RING_RADIUS}
            stroke={theme.primary}
            strokeWidth={RING_STROKE}
            strokeLinecap="round"
            fill="none"
            // A fifth of the circle, like the arc over the wordmark's y.
            strokeDasharray={`${RING_LENGTH * 0.2} ${RING_LENGTH}`}
          />
        </Svg>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: {
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
  ring: {
    position: 'absolute',
    width: RING_SIZE,
    height: RING_SIZE,
  },
});
