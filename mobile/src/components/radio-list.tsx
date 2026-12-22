import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { selectionFeedback } from '@/lib/haptics';

/**
 * One choice from a list too long, or too wordy, for chips: a card of rows,
 * each with a radio button, divided by hairlines.
 */
export function RadioList<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  /** Names the group for screen readers. */
  label: string;
  options: { value: T; label: string }[];
  value?: T;
  onChange: (value: T) => void;
}) {
  const theme = useTheme();
  return (
    <Card flush accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((option, i) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => {
              if (!selected) selectionFeedback();
              onChange(option.value);
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={option.label}
            style={({ pressed }) => [
              styles.row,
              i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
              pressed && { backgroundColor: theme.backgroundElement },
            ]}>
            <View style={[styles.ring, { borderColor: selected ? theme.selected : theme.borderStrong }]}>
              {selected ? <View style={[styles.dot, { backgroundColor: theme.selected }]} /> : null}
            </View>
            <ThemedText type={selected ? 'smallBold' : 'small'} style={styles.label}>
              {option.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
    minHeight: 52,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.twoHalf,
  },
  ring: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  label: {
    flex: 1,
  },
});
