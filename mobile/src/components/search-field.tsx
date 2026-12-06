import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { Icon } from '@/components/icon';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fontFamilyFor } from '@/lib/fonts';

export type SearchFieldProps = Pick<TextInputProps, 'autoFocus' | 'onSubmitEditing'> & {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
};

/** The filled search bar used wherever the app searches places, with a clear button once there's text. */
export function SearchField({ value, onChangeText, placeholder, ...rest }: SearchFieldProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  return (
    <View style={[styles.field, { backgroundColor: theme.backgroundElement }]}>
      <Icon name="search" size={20} color="textSecondary" />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.textSecondary}
        accessibilityLabel={placeholder}
        returnKeyType="search"
        autoCorrect={false}
        style={[styles.input, { color: theme.text, fontFamily: fontFamilyFor(400, i18n.language === 'am') }]}
        {...rest}
      />
      {value ? (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel={t('common.clearSearch')}
          hitSlop={12}
          style={[styles.clear, { backgroundColor: theme.textTertiary }]}>
          <Icon name="x" size={12} color="background" strokeWidth={3} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 48,
    borderRadius: Radius.button,
    paddingHorizontal: 14,
  },
  input: {
    flex: 1,
    fontSize: 16,
    minHeight: 48,
  },
  clear: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
