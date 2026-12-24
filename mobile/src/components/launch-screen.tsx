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
// A quick start never shows the arc; only a wait this long does. On Android
// the same arc is already turning natively behind this screen by the time
// it draws (plugins/android/LaunchRing.kt), so it carries straight on.
const ARC_ALREADY_SHOWING = Platform.OS === 'android';
const ARC_DELAY_MS = 450;

/**
 * Takes over from the native splash with the same mark in the same place,
 * then, if startup takes a moment (sign-in state, language, fonts), circles it
 * with a slow green arc. Once everything is ready, the mark grows slightly
 * and the screen fades into the app.
 */
export function LaunchScreen({ ready }: { ready: boolean }) {
  const theme = useTheme();
  const [gone, setGone] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [spin] = useState(() => new Animated.Value(0));
  const [arc] = useState(() => new Animated.Value(ARC_ALREADY_SHOWING ? 1 : 0));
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
      duration: reduceMotion ? 150 : 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    out.start(({ finished }) => finished && setGone(true));
    return () => out.stop();
  }, [ready, reduceMotion, exit]);

  // The window behind the app is painted like the splash (see
  // plugins/with-launch-window.js) to cover the moment before this draws.
  // Once the app is up it's the plain background, so the mark can't show
  // through later (a keyboard resize, a screen transition).
  useEffect(() => {
    if (gone) void SystemUI.setBackgroundColorAsync(theme.background);
  }, [gone, theme.background]);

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
