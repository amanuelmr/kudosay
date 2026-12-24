import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useRevealFocusedField } from '@/hooks/use-reveal-focused-field';
import { useTheme } from '@/hooks/use-theme';

/**
 * A screen that's a form: content that scrolls, and a bar of buttons kept at
 * the bottom, with the last error shown just above them.
 *
 * The app draws edge to edge, so the window doesn't shrink for the keyboard:
 * this lifts the form instead, keeping the field being typed in and the bar
 * above it.
 */
export function FormScreen({
  header,
  children,
  footer,
  error,
  scrollRef,
}: {
  /** Stays put above the scrolling content (a progress bar, say). */
  header?: ReactNode;
  children: ReactNode;
  /** The buttons in the bottom bar. */
  footer: ReactNode;
  error?: string;
  scrollRef?: RefObject<ScrollView | null>;
}) {
  const theme = useTheme();
  // How far down the screen the form starts (below the status bar and
  // header): KeyboardAvoidingView measures itself from there, but the
  // keyboard's position is given from the top of the screen.
  const formRef = useRef<View>(null);
  const [formTop, setFormTop] = useState(0);
  // The keyboard covers the bottom safe area too, so the bar needn't clear it.
  const { bottom: bottomInset } = useSafeAreaInsets();
  const reveal = useRevealFocusedField(scrollRef);

  return (
    <ThemedView style={styles.container}>
      <View
        ref={formRef}
        style={styles.container}
        onLayout={() => formRef.current?.measureInWindow((_x, y) => setFormTop(y))}>
        <KeyboardAvoidingView
          style={styles.container}
          behavior="padding"
          keyboardVerticalOffset={formTop - bottomInset}>
          <SafeAreaView style={styles.container} edges={['bottom']}>
            {header}
            <ScrollView
              {...reveal}
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
              // iOS has no back key to put the keyboard away, and a multiline field's
              // return key adds a line: dragging the form closes it.
              keyboardDismissMode="on-drag">
              {children}
            </ScrollView>
            <View style={[styles.bar, { backgroundColor: theme.background, borderTopColor: theme.border }]}>
              {error ? <FormError message={error} /> : null}
              <View style={styles.buttons}>{footer}</View>
            </View>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </View>
    </ThemedView>
  );
}

/** A failure to act on, in a tinted note with an alert icon. */
export function FormError({ message }: { message: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.error, { backgroundColor: theme.dangerContainer }]} accessibilityLiveRegion="polite">
      <Icon name="alert" size={16} color="danger" />
      <ThemedText type="small" themeColor="danger" style={styles.errorText}>
        {message}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.five,
  },
  bar: {
    gap: Spacing.twoHalf,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.twoHalf,
    paddingBottom: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  error: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
    borderRadius: Radius.md,
    padding: Spacing.twoHalf,
  },
  errorText: {
    flex: 1,
  },
  buttons: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
});
