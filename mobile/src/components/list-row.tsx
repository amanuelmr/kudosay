import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ListRowProps = {
  icon: IconName;
  label: string;
  detail?: string;
  onPress: () => void;
  destructive?: boolean;
  /** Replaces the chevron: a value ("English") or a control (a switch); null for nothing. */
  trailing?: React.ReactNode;
  /** A hairline above, for every row in a group but the first. */
  divided?: boolean;
  /**
   * For a row that toggles a trailing switch: screen readers then hear one
   * switch with its state, rather than a button wrapping an unreachable one.
   */
  toggled?: boolean;
};

/**
 * A settings-style row: line icon, label, optional detail, then a chevron or
 * a trailing control. Rows sit in a flush Card, which gives the group its edge.
 */
export function ListRow({ icon, label, detail, onPress, destructive, trailing, divided, toggled }: ListRowProps) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={toggled === undefined ? 'button' : 'switch'}
      accessibilityState={toggled === undefined ? undefined : { checked: toggled }}
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      style={({ pressed }) => [
        styles.row,
        divided && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
        pressed && { backgroundColor: theme.backgroundElement },
      ]}>
      <Icon name={icon} size={22} color={destructive ? 'danger' : 'text'} strokeWidth={1.9} />
      <View style={styles.text}>
        <ThemedText themeColor={destructive ? 'danger' : 'text'} style={styles.label}>
          {label}
        </ThemedText>
        {detail ? (
          <ThemedText type="small" themeColor="textSecondary">
            {detail}
          </ThemedText>
        ) : null}
      </View>
      {trailing !== undefined ? (
        trailing
      ) : destructive ? null : (
        <Icon name="chevron-right" size={18} color="textTertiary" />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 56,
    paddingVertical: Spacing.twoHalf,
    paddingHorizontal: Spacing.three,
  },
  text: {
    flex: 1,
    gap: Spacing.half,
  },
  label: {
    fontWeight: 600,
  },
});
