import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { categoryIcon } from '@/features/categories/category-style';
import { useTheme } from '@/hooks/use-theme';

export type CategoryTileProps = {
  name: string;
  /** Read out instead of the shown name, e.g. the full name behind a short one. */
  accessibilityLabel?: string;
  code?: string;
  onPress: () => void;
};

/**
 * A category as a card in Home's two-column grid: the name leads, top left,
 * in two lines at most; the icon sits quietly in the corner.
 */
export function CategoryTile({ name, accessibilityLabel, code, onPress }: CategoryTileProps) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? name}
      style={({ pressed }) => [styles.card, { backgroundColor: theme.backgroundElement }, pressed && styles.pressed]}>
      <ThemedText type="smallBold" numberOfLines={2} style={styles.label}>
        {name}
      </ThemedText>
      <View style={styles.icon}>
        <Icon name={categoryIcon(code)} size={22} color="textSecondary" strokeWidth={1.8} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minHeight: 92,
    borderRadius: Radius.lg,
    padding: Spacing.three,
    justifyContent: 'space-between',
  },
  pressed: {
    opacity: 0.7,
  },
  label: {
    // Room for two lines beside the icon's corner.
    paddingRight: Spacing.two,
  },
  icon: {
    alignSelf: 'flex-end',
  },
});
