import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';

import { Button, type ButtonVariant } from '@/components/button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useProfile } from '@/features/profile/queries';
import { successFeedback } from '@/lib/haptics';

import { actionErrorKey, canModerate } from './helpers';
import { useModerationAction, type ModerationAction } from './queries';

export type Choice = {
  label: string;
  variant?: ButtonVariant;
  /** Asked before going ahead. */
  confirm?: boolean;
  /** Replaces the general "Are you sure?". */
  confirmBody?: string;
  requiresNote?: boolean;
  /** Stay on the screen afterwards, for an action that does not close the item; its button then goes. */
  stay?: boolean;
  action: (note: string) => ModerationAction;
};

/** A note field and the actions a moderator can take on one item. */
export function Decision({ choices, noteLabel }: { choices: Choice[]; noteLabel?: string }) {
  const { t } = useTranslation();
  const profile = useProfile();
  const mutation = useModerationAction();
  const [note, setNote] = useState('');
  const [missingNote, setMissingNote] = useState(false);
  const [done, setDone] = useState<string>();

  function run(choice: Choice) {
    mutation.mutate(choice.action(note), {
      onSuccess: () => {
        successFeedback();
        if (choice.stay) setDone(choice.label);
        else router.back();
      },
    });
  }

  function choose(choice: Choice) {
    const missing = !!choice.requiresNote && !note.trim();
    setMissingNote(missing);
    if (missing) return;
    if (!choice.confirm) return run(choice);
    Alert.alert(choice.label, choice.confirmBody ?? t('moderation.confirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: choice.label, style: 'destructive', onPress: () => run(choice) },
    ]);
  }

  return (
    <View style={styles.container}>
      <TextField
        label={noteLabel ?? t('moderation.note')}
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={2000}
        error={missingNote ? t('moderation.noteRequired') : undefined}
      />
      {choices.filter((choice) => choice.label !== done).map((choice) => (
        <Button
          key={choice.label}
          title={choice.label}
          variant={choice.variant}
          disabled={mutation.isPending}
          onPress={() => choose(choice)}
        />
      ))}
      {mutation.error ? (
        <ThemedText type="small" themeColor="danger" accessibilityLiveRegion="polite">
          {t(actionErrorKey(mutation.error, canModerate(profile.data?.roles), mutation.variables?.type))}
        </ThemedText>
      ) : done ? (
        <ThemedText type="small" themeColor="textSecondary" accessibilityLiveRegion="polite">
          {t('moderation.done', { action: done })}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: Spacing.two },
});
