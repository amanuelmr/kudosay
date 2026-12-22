import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { ApiError } from '@/api/client';
import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { FormError } from '@/components/form-screen';
import { Icon } from '@/components/icon';
import { RatingStars } from '@/components/rating-stars';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useEditResponse, usePostResponse } from '@/features/reviews/queries';
import { formatDate } from '@/lib/format';
import { successFeedback } from '@/lib/haptics';

type ListedReview = components['schemas']['ListedReview'];

const RESPONSE_MAX = 2000;

/** A review of the owner's place, with their public response and the editor for it. */
export function OwnerReviewCard({
  review,
  targetId,
  onEditStart,
}: {
  review: ListedReview;
  targetId: string;
  /** Called as the editor opens, so the list can keep the card in view. */
  onEditStart?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const postResponse = usePostResponse(targetId);
  const editResponse = useEditResponse(targetId);
  const existing = review.business_response;

  const [editing, setEditing] = useState(false);
  const [alreadyResponded, setAlreadyResponded] = useState(false);
  const [draft, setDraft] = useState(existing?.body ?? '');
  const inFlight = useRef(false);

  const name = review.reviewer_erased ? t('review.formerMember') : (review.reviewer_name ?? t('review.anonymous'));
  const rating = review.overall_rating ?? 0;
  const mutation = existing ? editResponse : postResponse;
  const changed = draft.trim() !== (existing?.body ?? '').trim();

  function startEditing() {
    postResponse.reset();
    editResponse.reset();
    setAlreadyResponded(false);
    setDraft(existing?.body ?? '');
    setEditing(true);
    onEditStart?.();
  }

  function cancel() {
    postResponse.reset();
    editResponse.reset();
    setEditing(false);
  }

  function save() {
    if (!draft.trim() || !review.id || inFlight.current) return;
    inFlight.current = true;
    const onSettled = () => {
      inFlight.current = false;
    };
    const onSuccess = () => {
      successFeedback();
      setEditing(false);
    };
    if (existing?.id) {
      editResponse.mutate({ responseId: existing.id, body: draft.trim() }, { onSuccess, onSettled });
    } else {
      postResponse.mutate(
        { reviewId: review.id, body: draft.trim() },
        {
          onSuccess,
          onSettled,
          onError: (err) => {
            // Someone else at the business answered first; theirs loads in
            // with the refreshed list, ready to edit.
            if (err instanceof ApiError && err.status === 409) {
              setEditing(false);
              setAlreadyResponded(true);
            }
          },
        }
      );
    }
  }

  return (
    <Card style={styles.card}>
      <View style={styles.author}>
        <Avatar name={name} size={36} />
        <View style={styles.flex}>
          <ThemedText type="smallBold" numberOfLines={1}>
            {name}
          </ThemedText>
          <View style={styles.ratingRow}>
            <RatingStars rating={rating} size={13} />
            {review.created_at ? (
              <ThemedText type="caption" themeColor="textSecondary">
                {formatDate(review.created_at, i18n.language)}
              </ThemedText>
            ) : null}
          </View>
        </View>
      </View>

      {review.title ? <ThemedText type="headline">{review.title}</ThemedText> : null}
      {review.body ? <ThemedText>{review.body}</ThemedText> : null}

      {alreadyResponded ? (
        <View style={[styles.note, { backgroundColor: theme.backgroundElement }]} accessibilityLiveRegion="polite">
          <Icon name="info" size={16} color="textSecondary" />
          <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
            {t('owner.alreadyResponded')}
          </ThemedText>
        </View>
      ) : null}

      {existing && !editing ? (
        <View style={[styles.response, { borderLeftColor: theme.primary, backgroundColor: theme.backgroundElement }]}>
          <View style={styles.responseTitle}>
            <Icon name="reply" size={15} color="text" />
            <ThemedText type="smallBold" style={styles.flex}>
              {t('owner.yourResponse')}
            </ThemedText>
            {existing.created_at ? (
              <ThemedText type="caption" themeColor="textSecondary">
                {formatDate(existing.created_at, i18n.language)}
              </ThemedText>
            ) : null}
          </View>
          <ThemedText type="small">{existing.body}</ThemedText>
        </View>
      ) : null}

      {editing ? (
        <View style={styles.editor}>
          <TextField
            label={existing ? t('owner.editResponseLabel') : t('owner.responseLabel')}
            hint={t('owner.responseHint', { number: draft.length, max: RESPONSE_MAX })}
            value={draft}
            onChangeText={setDraft}
            placeholder={t('owner.placeholder')}
            multiline
            autoFocus
            maxLength={RESPONSE_MAX}
            style={styles.input}
          />
          {mutation.error && !alreadyResponded ? <FormError message={t('owner.saveFailed')} /> : null}
          <View style={styles.actions}>
            <Button title={t('common.cancel')} variant="ghost" size="medium" onPress={cancel} />
            <Button
              title={existing ? t('common.save') : t('owner.postResponse')}
              size="medium"
              onPress={save}
              loading={mutation.isPending}
              disabled={!draft.trim() || !changed}
            />
          </View>
        </View>
      ) : (
        <View style={styles.actions}>
          <Button
            title={t(existing ? 'owner.editResponse' : 'owner.respond')}
            variant={existing ? 'ghost' : 'outline'}
            size="medium"
            icon={existing ? 'pencil' : 'reply'}
            onPress={startEditing}
          />
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.twoHalf,
  },
  author: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.half,
  },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
    borderRadius: Radius.md,
    padding: Spacing.twoHalf,
  },
  response: {
    borderRadius: Radius.md,
    borderLeftWidth: 3,
    padding: Spacing.twoHalf,
    gap: Spacing.one,
  },
  responseTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  editor: {
    gap: Spacing.twoHalf,
  },
  input: {
    minHeight: 110,
    maxHeight: 240,
    textAlignVertical: 'top',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.two,
  },
  flex: {
    flex: 1,
  },
});
