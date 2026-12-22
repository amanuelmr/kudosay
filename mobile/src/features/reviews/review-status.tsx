import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * A whole-screen moment in the review flow (a saved draft, a posted or
 * queued review): an icon, what happened, and the buttons for what's next,
 * kept at the bottom where the form's own buttons were.
 */
export function ReviewStatus({
  icon,
  tone = 'neutral',
  title,
  children,
  actions,
}: {
  icon: IconName;
  /** done: the review went through, so the icon takes the green. */
  tone?: 'neutral' | 'done';
  title: string;
  children?: ReactNode;
  actions: ReactNode;
}) {
  const theme = useTheme();
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.content}>
          <View
            style={[
              styles.iconWrap,
              { backgroundColor: tone === 'done' ? theme.primaryContainer : theme.backgroundElement },
            ]}>
            <Icon
              name={icon}
              size={32}
              color={tone === 'done' ? 'onPrimaryContainer' : 'text'}
              strokeWidth={tone === 'done' ? 2.4 : 1.8}
            />
          </View>
          <ThemedText type="title" accessibilityRole="header" style={styles.center}>
            {title}
          </ThemedText>
          <View style={styles.body}>{children}</View>
        </ScrollView>
        <View style={[styles.actions, { borderTopColor: theme.border }]}>{actions}</View>
      </SafeAreaView>
    </ThemedView>
  );
}

/** A paragraph under ReviewStatus's title. */
export function ReviewStatusText({ children }: { children: ReactNode }) {
  return (
    <ThemedText themeColor="textSecondary" style={styles.center}>
      {children}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
  },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.one,
  },
  body: {
    gap: Spacing.two,
    alignSelf: 'stretch',
  },
  center: {
    textAlign: 'center',
  },
  actions: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.twoHalf,
    paddingBottom: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
