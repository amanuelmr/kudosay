import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { components } from '@/api/schema';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { SegmentedControl } from '@/components/segmented-control';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { categoryName } from '@/features/targets/category-name';
import { useCategories } from '@/features/targets/queries';
import { useTheme } from '@/hooks/use-theme';
import { FilterChip } from './filter-chip';
import { MIN_RATING_OPTIONS, TARGET_TYPES, type SearchFilters } from './types';

export type FiltersSheetProps = {
  visible: boolean;
  filters: SearchFilters;
  onApply: (filters: SearchFilters) => void;
  onClose: () => void;
};

// A React Native Modal rather than a gesture-driven bottom sheet library —
// no extra native dependency, at the cost of no drag-to-dismiss. The handle
// is a visual cue only; the scrim, the close button and Back all dismiss.
export function FiltersSheet({ visible, filters, onApply, onClose }: FiltersSheetProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const categories = useCategories();
  const [draft, setDraft] = useState(filters);

  // Resets the draft to the applied filters each time the sheet opens.
  // Adjusting state during render (React's documented pattern for "reset
  // when a prop changes") rather than in an effect, so opening the sheet
  // doesn't cost an extra render pass showing stale draft first.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setDraft(filters);
  }

  function toggleType(type: components['schemas']['TargetType']) {
    setDraft((prev) => ({ ...prev, type: prev.type === type ? undefined : type }));
  }

  function toggleCategory(id: string) {
    setDraft((prev) => ({ ...prev, category: prev.category === id ? undefined : id }));
  }

  const ratingOptions = [
    { label: t('search.anyRating'), value: 0 },
    ...MIN_RATING_OPTIONS.map((rating) => ({ label: `${rating.toFixed(1)}+`, value: rating })),
  ];

  return (
    <Modal visible={visible} animationType="slide" transparent statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel={t('search.closeFilters')} />
      <View style={[styles.sheet, { backgroundColor: theme.surface }]}>
        <View style={[styles.handle, { backgroundColor: theme.borderStrong }]} />
        <View style={styles.titleRow}>
          <ThemedText type="subtitle" accessibilityRole="header">
            {t('search.filters')}
          </ThemedText>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('search.closeFilters')} hitSlop={12}>
            <Icon name="x" size={24} color="text" />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          <Section title={t('search.category')}>
            <View style={styles.chips}>
              {(categories.data ?? []).map((category) => (
                <FilterChip
                  key={category.id}
                  label={categoryName(category) ?? t('common.unnamed')}
                  selected={draft.category === category.id}
                  onPress={() => toggleCategory(category.id ?? '')}
                />
              ))}
            </View>
          </Section>

          <Section title={t('search.typeLabel')}>
            <View style={styles.chips}>
              {TARGET_TYPES.map((type) => (
                <FilterChip
                  key={type}
                  label={t(`search.type.${type}`)}
                  selected={draft.type === type}
                  onPress={() => toggleType(type)}
                />
              ))}
            </View>
          </Section>

          <Section title={t('search.minRating')}>
            <SegmentedControl
              accessibilityLabel={t('search.minRating')}
              options={ratingOptions}
              value={draft.minRating ?? 0}
              onChange={(rating) => setDraft((prev) => ({ ...prev, minRating: rating || undefined }))}
            />
          </Section>

          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <ThemedText type="headline">{t('search.verifiedOnly')}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {t('search.verifiedOnlyHint')}
              </ThemedText>
            </View>
            <Switch
              value={!!draft.verified}
              onValueChange={(on) => setDraft((prev) => ({ ...prev, verified: on || undefined }))}
              accessibilityLabel={t('search.verifiedOnly')}
              trackColor={{ true: theme.primary, false: theme.textTertiary }}
              thumbColor="#FFFFFF"
              ios_backgroundColor={theme.textTertiary}
            />
          </View>
        </ScrollView>

        <View
          style={[
            styles.footer,
            { borderTopColor: theme.border, paddingBottom: Math.max(insets.bottom, Spacing.three) + Spacing.two },
          ]}>
          <Button title={t('search.clearAll')} variant="secondary" onPress={() => setDraft({})} style={styles.clear} />
          <Button title={t('search.showResults')} onPress={() => onApply(draft)} style={styles.apply} />
        </View>
      </View>
    </Modal>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <ThemedText type="headline" accessibilityRole="header">
        {title}
      </ThemedText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: 'rgba(14,16,19,0.45)',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '88%',
    paddingTop: Spacing.two,
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: Spacing.three,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
  },
  content: {
    padding: Spacing.four,
    gap: Spacing.four,
  },
  section: {
    gap: Spacing.twoHalf,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  switchText: {
    flex: 1,
    gap: 2,
  },
  footer: {
    flexDirection: 'row',
    gap: Spacing.twoHalf,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  clear: {
    flex: 1,
  },
  apply: {
    flex: 2,
  },
});
