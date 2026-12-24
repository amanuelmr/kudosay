import { router } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { Logo } from '@/components/logo';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useRevealFocusedField } from '@/hooks/use-reveal-focused-field';
import { useTheme } from '@/hooks/use-theme';

/**
 * The frame every sign-in screen shares: a way out at the top, the wordmark
 * or an icon, a title and a line of explanation, then the form, all lifted
 * above the keyboard.
 */
export function AuthScreen({
  title,
  body,
  icon,
  showLogo,
  closeLabel,
  note,
  children,
  footer,
}: {
  title: string;
  body?: string;
  /** Shown above the title on the screens that aren't the front door. */
  icon?: IconName;
  showLogo?: boolean;
  /**
   * What the top-left ✕ is called when it leaves sign-in altogether. It's a
   * ✕ whenever this is the first screen of the sign-in stack, since going
   * back from there closes it; otherwise a ‹ back.
   */
  closeLabel?: string;
  /** A tinted note above the form: why sign-in is needed, or that a password was changed. */
  note?: { icon: IconName; text: string };
  children: ReactNode;
  /** Under the form: links to the other auth screens. */
  footer?: ReactNode;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  // The app draws edge to edge, so the window doesn't shrink for the
  // keyboard. KeyboardAvoidingView measures itself from where the screen
  // starts, which isn't the top of the window when it's shown as a sheet
  // (iOS), while the keyboard's position is from the top of the window.
  const frameRef = useRef<View>(null);
  const [frameTop, setFrameTop] = useState(0);
  const { bottom } = useSafeAreaInsets();
  const reveal = useRevealFocusedField();
  const canGoBack = router.canGoBack();
  const closes = !router.canDismiss();

  return (
    <ThemedView style={styles.container}>
      <View
        ref={frameRef}
        style={styles.container}
        onLayout={() => frameRef.current?.measureInWindow((_x, y) => setFrameTop(y))}>
        <KeyboardAvoidingView
          style={styles.container}
          behavior="padding"
          keyboardVerticalOffset={frameTop - bottom}>
          <SafeAreaView style={styles.container}>
            <View style={styles.topBar}>
              {canGoBack ? (
                <Pressable
                  onPress={() => router.back()}
                  accessibilityRole="button"
                  accessibilityLabel={closes ? (closeLabel ?? t('common.close')) : t('common.back')}
                  hitSlop={4}
                  style={({ pressed }) => [styles.topButton, pressed && styles.pressed]}>
                  <Icon name={closes ? 'x' : 'chevron-left'} size={24} />
                </Pressable>
              ) : null}
            </View>
            <ScrollView
              {...reveal}
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
              // iOS has no back key to put the keyboard away, and a multiline field's
              // return key adds a line: dragging the form closes it.
              keyboardDismissMode="on-drag">
              <View style={styles.heading}>
                {showLogo ? (
                  <View style={styles.logo}>
                    <Logo height={32} />
                  </View>
                ) : icon ? (
                  <View style={[styles.icon, { backgroundColor: theme.primaryContainer }]}>
                    <Icon name={icon} size={26} color="onPrimaryContainer" strokeWidth={1.9} />
                  </View>
                ) : null}
                <ThemedText type="title" accessibilityRole="header">
                  {title}
                </ThemedText>
                {body ? <ThemedText themeColor="textSecondary">{body}</ThemedText> : null}
              </View>
  
              {note ? (
                <View
                  style={[styles.note, { backgroundColor: theme.backgroundElement }]}
                  accessibilityLiveRegion="polite">
                  <Icon name={note.icon} size={18} />
                  <ThemedText type="small" style={styles.noteText}>
                    {note.text}
                  </ThemedText>
                </View>
              ) : null}
  
              <View style={styles.form}>{children}</View>
              {footer ? <View style={styles.footer}>{footer}</View> : null}
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </View>
    </ThemedView>
  );
}

/** "Don't have an account?" followed by a link that does something about it. */
export function AuthLink({
  prompt,
  action,
  onPress,
  style,
}: {
  prompt?: string;
  action: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={prompt ? `${prompt} ${action}` : action}
      style={({ pressed }) => [styles.link, style, pressed && styles.pressed]}>
      <ThemedText type="small" style={styles.center}>
        {prompt ? <ThemedText type="small" themeColor="textSecondary">{`${prompt} `}</ThemedText> : null}
        <ThemedText type="smallBold">{action}</ThemedText>
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    height: 52,
    paddingHorizontal: Spacing.two,
    justifyContent: 'center',
  },
  topButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.five,
    gap: Spacing.four,
  },
  heading: {
    gap: Spacing.two,
  },
  logo: {
    marginBottom: Spacing.three,
  },
  icon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.two,
  },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
    padding: Spacing.twoHalf,
    borderRadius: Radius.md,
  },
  noteText: {
    flex: 1,
  },
  form: {
    gap: Spacing.three,
  },
  footer: {
    gap: Spacing.one,
    alignItems: 'center',
  },
  link: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: Spacing.two,
  },
  center: {
    textAlign: 'center',
  },
});
