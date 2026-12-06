import { StyleSheet, View } from 'react-native';

import { Skeleton } from '@/components/skeleton';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** The hairline between rows of a place list. */
export function TargetListSeparator() {
  const theme = useTheme();
  return <View style={[styles.separator, { backgroundColor: theme.border }]} />;
}

/** Loading placeholders in the shape of a place list. */
export function TargetListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: rows }, (_, index) => (
        <View key={index}>
          {index > 0 ? <TargetListSeparator /> : null}
          <View style={styles.row}>
            <Skeleton width={72} height={72} radius={Radius.md} />
            <View style={styles.lines}>
              <Skeleton width="60%" height={16} />
              <Skeleton width="35%" height={12} />
              <Skeleton width="50%" height={12} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  separator: {
    height: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    gap: 14,
    paddingVertical: Spacing.twoHalf,
  },
  lines: {
    flex: 1,
    gap: Spacing.two,
    paddingTop: 2,
  },
});
