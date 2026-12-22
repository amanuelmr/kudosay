import { useState, type ReactNode, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { fontFamilyFor } from '@/lib/fonts';
import { Radius, Spacing } from '@/constants/theme';

export type TextFieldProps = TextInputProps & {
  label: string;
  error?: string;
  /** A line of guidance under the field, replaced by the error when there is one. */
  hint?: string;
  /** A small control inside the field's right edge (a show-password button, say). */
  accessory?: ReactNode;
  /** The input itself, to move focus to it from the field before. */
  ref?: Ref<TextInput>;
};

// A visible label (not placeholder-only) plus an announced error, per
// docs/frontend-handoff.md §6: placeholder-only labels and silent errors
// both fail WCAG 2.1 AA form guidance.
export function TextField({ label, error, hint, accessory, style, ref, ...inputProps }: TextFieldProps) {
  const theme = useTheme();
  const { i18n } = useTranslation();
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.container}>
      <ThemedText type="smallBold">{label}</ThemedText>
      <View>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={error ? undefined : hint}
          placeholderTextColor={theme.textSecondary}
          style={[
            styles.input,
            {
              color: theme.text,
              backgroundColor: theme.surface,
              borderColor: error ? theme.danger : focused ? theme.text : theme.borderStrong,
              borderWidth: focused || error ? 2 : 1.5,
              fontFamily: fontFamilyFor(400, i18n.language === 'am'),
            },
            accessory ? styles.withAccessory : null,
            style,
          ]}
          {...inputProps}
          onFocus={(e) => {
            setFocused(true);
            inputProps.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            inputProps.onBlur?.(e);
          }}
        />
        {accessory ? <View style={styles.accessory}>{accessory}</View> : null}
      </View>
      {error ? (
        <ThemedText type="small" themeColor="danger" accessibilityLiveRegion="polite">
          {error}
        </ThemedText>
      ) : hint ? (
        // Screen readers get it as the field's hint, so not a second time here.
        <ThemedText
          type="small"
          themeColor="textSecondary"
          importantForAccessibility="no"
          accessibilityElementsHidden>
          {hint}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.two,
  },
  input: {
    minHeight: 52,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: Spacing.twoHalf,
    fontSize: 16,
  },
  withAccessory: {
    paddingRight: 52,
  },
  accessory: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 4,
    justifyContent: 'center',
  },
});
