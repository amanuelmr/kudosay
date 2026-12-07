import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { selectionFeedback } from '@/lib/haptics';

/** Five tappable stars. Each one is at least 44pt square, whatever size it's drawn at. */
export function StarPicker({
  value,
  onChange,
  size = 28,
  label,
}: {
  value?: number;
  onChange: (rating: number) => void;
  size?: number;
  label: string;
}) {
  const { t } = useTranslation();
  const target = Math.max(44, size + 8);
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {[1, 2, 3, 4, 5].map((star) => {
        const on = value != null && star <= value;
        return (
          <Pressable
            key={star}
            onPress={() => {
              if (star !== value) selectionFeedback();
              onChange(star);
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: value === star }}
            accessibilityLabel={t('rating.starOption', { label, count: star })}
            style={({ pressed }) => [styles.star, { width: target, height: target }, pressed && styles.pressed]}>
            <Icon name="star" size={size} color={on ? 'rating' : 'ratingEmpty'} filled strokeWidth={on ? 2 : 1.5} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
  },
  star: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
});
