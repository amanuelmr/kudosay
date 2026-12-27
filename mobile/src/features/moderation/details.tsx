import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { Card } from '@/components/card';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useProfile } from '@/features/profile/queries';

import { Decision, type Choice } from './decision';
import { canSuspend } from './helpers';
import { ModerationScreen } from './moderation-screen';
import { usePlace, useQueue, useReport, useReview, type Place, type Review } from './queries';

/** A titled card; empty lines are left out. */
function Info({ title, lines }: { title: string; lines: (string | undefined | null)[] }) {
  return (
    <Card style={styles.info}>
      <ThemedText type="headline">{title}</ThemedText>
      {lines.filter(Boolean).map((line, index) => (
        <ThemedText key={index} type="small" themeColor="textSecondary">
          {line}
        </ThemedText>
      ))}
    </Card>
  );
}

function PlaceInfo({ place }: { place: Place }) {
  return (
    <Info
      title={place.name ?? ''}
      lines={[place.address_text, place.landmark, place.phone, place.website, place.description]}
    />
  );
}

function ReviewInfo({ review }: { review: Review }) {
  const { t } = useTranslation();
  return (
    <Info
      title={review.title || t('moderation.review')}
      lines={[t('moderation.rating', { rating: review.overall_rating }), review.body]}
    />
  );
}

export function ReportDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const profile = useProfile();
  const report = useReport(id);
  const review = useReview(report.data?.review_id);
  const place = usePlace(report.data?.target_id);
  const subject = report.data?.review_id ? review : place;

  return (
    <ModerationScreen loads={report.data ? [report, subject] : [report]}>
      {() => {
        const { reason, details, review_id: reviewId, target_id: targetId } = report.data!;
        const authorId = review.data?.user_id;
        const choices: Choice[] = (['hide', 'remove'] as const).map((action) => ({
          label: t(`moderation.${action}`),
          variant: 'destructive',
          confirm: true,
          action: (note) =>
            reviewId
              ? { type: 'review', id: reviewId, action, note, reportId: id }
              : { type: 'place', id: targetId!, action, note, reportId: id },
        }));
        choices.push({
          label: t('moderation.dismiss'),
          variant: 'secondary',
          confirm: true,
          action: (note) => ({ type: 'dismiss', id, note }),
        });
        if (authorId && authorId !== profile.data?.id && canSuspend(profile.data?.roles)) {
          choices.push({
            label: t('moderation.suspend'),
            variant: 'outline',
            confirm: true,
            confirmBody: t('moderation.suspendConfirm'),
            stay: true,
            action: (note) => ({ type: 'suspend', id: authorId, note }),
          });
        }
        return (
          <>
            <Info
              title={t(reviewId ? `report.reasons.${reason}` : `report.place.reasons.${reason}`, {
                defaultValue: reason,
              })}
              lines={[details]}
            />
            {review.data ? <ReviewInfo review={review.data} /> : null}
            {place.data ? <PlaceInfo place={place.data} /> : null}
            <Decision choices={choices} />
          </>
        );
      }}
    </ModerationScreen>
  );
}

export function PlaceDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const place = usePlace(id);
  return (
    <ModerationScreen loads={[place]}>
      {() => (
        <>
          <PlaceInfo place={place.data!} />
          <Decision
            noteLabel={t('moderation.reason')}
            choices={[
              { label: t('moderation.approve'), action: (note) => ({ type: 'place', id, action: 'approve', note }) },
              {
                label: t('moderation.reject'),
                variant: 'destructive',
                confirm: true,
                requiresNote: true,
                action: (note) => ({ type: 'place', id, action: 'remove', note }),
              },
            ]}
          />
        </>
      )}
    </ModerationScreen>
  );
}

export function ReviewDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const review = useReview(id);
  const place = usePlace(review.data?.target_id);
  return (
    <ModerationScreen loads={review.data ? [review, place] : [review]}>
      {() => (
        <>
          {place.data ? <PlaceInfo place={place.data} /> : null}
          <ReviewInfo review={review.data!} />
          <Decision
            noteLabel={t('moderation.reason')}
            choices={[
              { label: t('moderation.approve'), action: (note) => ({ type: 'review', id, action: 'approve', note }) },
              {
                label: t('moderation.reject'),
                variant: 'destructive',
                confirm: true,
                requiresNote: true,
                action: (note) => ({ type: 'review', id, action: 'reject', note }),
              },
            ]}
          />
        </>
      )}
    </ModerationScreen>
  );
}

export function ClaimDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const claims = useQueue('claims');
  return (
    <ModerationScreen loads={[claims]}>
      {() => {
        const claim = claims.data?.find((item) => item.id === id);
        if (!claim) return <ThemedText>{t('moderation.alreadyDecided')}</ThemedText>;
        return (
          <>
            <Info
              title={claim.place_name}
              lines={[
                t('moderation.claimant', { name: claim.claimant_name }),
                t('moderation.owners', { count: claim.owner_count }),
                claim.message,
              ]}
            />
            <Decision
              choices={[
                {
                  label: t('moderation.approve'),
                  confirm: true,
                  action: (note) => ({ type: 'claim', id, decision: 'approved', note }),
                },
                {
                  label: t('moderation.deny'),
                  variant: 'destructive',
                  confirm: true,
                  action: (note) => ({ type: 'claim', id, decision: 'rejected', note }),
                },
              ]}
            />
          </>
        );
      }}
    </ModerationScreen>
  );
}

const styles = StyleSheet.create({
  info: { gap: Spacing.one },
});
