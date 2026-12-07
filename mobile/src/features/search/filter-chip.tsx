import { Pressable, StyleSheet } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { selectionFeedback } from '@/lib/haptics';

export type FilterChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: IconName;
  /** When the visible label alone doesn't say enough, e.g. how many filters are on. */
  accessibilityLabel?: string;
};

export function FilterChip({ label, selected, onPress, icon, accessibilityLabel }: FilterChipProps) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => {
        selectionFeedback();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected }}
      // Visually 38px tall; the touch area extends to the 44px minimum.
      hitSlop={{ top: 3, bottom: 3 }}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: selected ? theme.selected : theme.backgroundElement, opacity: pressed ? 0.8 : 1 },
      ]}>
      {icon ? <Icon name={icon} size={16} color={selected ? 'onSelected' : 'text'} /> : null}
      <ThemedText type="smallBold" themeColor={selected ? 'onSelected' : 'text'}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 38,
    borderRadius: Radius.full,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
});
