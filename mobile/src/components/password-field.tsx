import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';

import { Icon } from '@/components/icon';
import { TextField, type TextFieldProps } from '@/components/text-field';

/** A password box with a button to show what's been typed, since it's easy to mistype on a phone. */
export function PasswordField(props: Omit<TextFieldProps, 'secureTextEntry' | 'accessory'>) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  return (
    <TextField
      {...props}
      secureTextEntry={!visible}
      autoCapitalize="none"
      autoCorrect={false}
      accessory={
        <Pressable
          onPress={() => setVisible((v) => !v)}
          accessibilityRole="button"
          accessibilityLabel={t(visible ? 'auth.hidePassword' : 'auth.showPassword')}
          hitSlop={4}
          style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}>
          <Icon name={visible ? 'eye-off' : 'eye'} size={20} color="textSecondary" />
        </Pressable>
      }
    />
  );
}

const styles = StyleSheet.create({
  toggle: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
});
