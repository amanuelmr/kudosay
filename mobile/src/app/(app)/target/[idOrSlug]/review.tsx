import { useMutation } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import { getCurrentUserId } from '@/auth/storage';
import type { components } from '@/api/schema';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { QueryError } from '@/components/query-error';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { clearDraft, discardDraft, loadDraft, saveDraft, type ReviewDraft } from '@/features/reviews/drafts';
import { generateIdempotencyKey } from '@/features/reviews/idempotency';
import { enqueueReviewSubmission } from '@/features/reviews/offline-queue';
import { invalidateReviewCaches, submitReview, submitReviewEdit, useCriteria, useReview } from '@/features/reviews/queries';
import { isConnected } from '@/lib/network-status';
import { INITIAL_REVIEW_FORM, type ReviewFormState } from '@/features/reviews/types';
import { canProceedFromStep, criteriaGate, REVIEW_STEP_COUNT } from '@/features/reviews/form-steps';
import { CriteriaStep } from '@/features/reviews/steps/criteria-step';
import { ContextStep } from '@/features/reviews/steps/context-step';
import { DisclosureStep } from '@/features/reviews/steps/disclosure-step';
import { RatingStep } from '@/features/reviews/steps/rating-step';
import { MAX_PHOTOS, TextPhotoStep } from '@/features/reviews/steps/text-photo-step';
import { recoverPendingPhoto } from '@/features/reviews/photos';
import { ReviewFormHeader } from '@/features/reviews/review-form-header';
import { ReviewStatus, ReviewStatusText } from '@/features/reviews/review-status';
import { formatRelative } from '@/lib/format';
import { successFeedback } from '@/lib/haptics';
import { shareReview } from '@/features/share/share';
import { useCategories, useTarget } from '@/features/targets/queries';

// Existing media is left untouched (photos here are only newly added ones —
// see submitReviewEdit); discovery_source/expectation_match come back from
// the API as plain strings rather than their enum types (a spec looseness,
// not a validation gap — only enum members are ever actually stored).
function withPhoto(form: ReviewFormState, uri: string | undefined): ReviewFormState {
  if (!uri || form.photos.length >= MAX_PHOTOS || form.photos.some((p) => p.uri === uri)) return form;
  return { ...form, photos: [...form.photos, { uri }] };
}

function reviewToFormState(review: components['schemas']['Review']): ReviewFormState {
  return {
    overallRating: review.overall_rating,
    criterionScores: review.criterion_scores ?? {},
    title: review.title ?? '',
    body: review.body ?? '',
    photos: [],
    experienceDate: review.experience_date?.slice(0, 10) ?? '',
    discoverySource: review.discovery_source as components['schemas']['DiscoverySource'] | undefined,
    expectationMatch: review.expectation_match as components['schemas']['ExpectationMatch'] | undefined,
    pricePaid: review.price_paid != null ? String(review.price_paid) : '',
    incentiveType: review.incentive_type ?? 'none',
    materialConnection: review.material_connection ?? 'none',
    disclosureDetails: review.disclosure_details ?? '',
  };
}

export default function WriteReviewScreen() {
  const { idOrSlug, reviewId } = useLocalSearchParams<{ idOrSlug: string; reviewId?: string }>();
  const isEditing = !!reviewId;
  const target = useTarget(idOrSlug);
  const existingReview = useReview(reviewId);
  const criteria = useCriteria(target.data?.category_id);
  const categories = useCategories();
  const category = categories.data?.find((c) => c.id === target.data?.category_id);
  const theme = useTheme();
  const { t } = useTranslation();

  const [step, setStep] = useState(0);
  const [form, setForm] = useState<ReviewFormState>(INITIAL_REVIEW_FORM);
  const [idempotencyKey] = useState(generateIdempotencyKey);
  const scrollRef = useRef<ScrollView>(null);
  // How far down the screen the form starts (below the status bar and
  // header): KeyboardAvoidingView measures itself from there, but the
  // keyboard's position is given from the top of the screen.
  const formRef = useRef<View>(null);
  const [formTop, setFormTop] = useState(0);
  // The keyboard covers the bottom safe area too, so the bar needn't clear it.
  const { bottom: bottomInset } = useSafeAreaInsets();

  // Each step starts at its top, not wherever the last one was scrolled to.
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [step]);

  // Hydrates the form from the fetched review exactly once it arrives —
  // adjusting state during render (not in an effect) so there's no extra
  // render pass showing the blank form first. See filters-sheet.tsx for the
  // same pattern.
  const [hydratedFrom, setHydratedFrom] = useState<string>();
  // The version the form's contents came from — not whatever version the
  // cached review holds at submit time. A background refetch can bring in a
  // newer version (an edit from another device); sending that with this
  // older content would silently overwrite it instead of getting a 412.
  const [hydratedVersion, setHydratedVersion] = useState<number>();
  if (isEditing && existingReview.data && hydratedFrom !== reviewId) {
    setHydratedFrom(reviewId);
    setHydratedVersion(existingReview.data.version);
    setForm(reviewToFormState(existingReview.data));
  }

  // Drafts (new reviews only — an edit reloads from the server). 'checking'
  // until the saved draft and any photo Android delivered after killing the
  // app are loaded; 'prompt' asks whether to continue a found draft.
  const targetId = target.data?.id;
  const [userId, setUserId] = useState<string | null>();
  const [draftState, setDraftState] = useState<'checking' | 'prompt' | 'ready'>(isEditing ? 'ready' : 'checking');
  const [foundDraft, setFoundDraft] = useState<ReviewDraft>();
  const [recoveredPhoto, setRecoveredPhoto] = useState<string>();

  useEffect(() => {
    if (isEditing || !targetId) return;
    let cancelled = false;
    (async () => {
      try {
        const uid = await getCurrentUserId();
        const [draft, recovered] = await Promise.all([
          uid ? loadDraft(uid, targetId) : undefined,
          recoverPendingPhoto().catch(() => undefined),
        ]);
        if (cancelled) return;
        setUserId(uid);
        setRecoveredPhoto(recovered);
        if (draft) {
          setFoundDraft(draft);
          setDraftState('prompt');
        } else {
          if (recovered) setForm((prev) => withPhoto(prev, recovered));
          setDraftState('ready');
        }
      } catch {
        // Secure storage or the draft file failed: write the review without
        // drafts (no user id means no autosave) rather than spin forever.
        if (!cancelled) setDraftState('ready');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isEditing, targetId]);

  function resumeDraft() {
    if (!foundDraft) return;
    setForm(withPhoto(foundDraft.form, recoveredPhoto));
    setStep(Math.min(foundDraft.step, REVIEW_STEP_COUNT - 1));
    setDraftState('ready');
  }

  function startOver() {
    if (userId && targetId) discardDraft(userId, targetId, foundDraft).catch(() => undefined);
    setForm(withPhoto(INITIAL_REVIEW_FORM, recoveredPhoto));
    setStep(0);
    setDraftState('ready');
  }

  function update<K extends keyof ReviewFormState>(key: K, value: ReviewFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  const submit = useMutation({
    // Run even when offline: this function queues the review itself then.
    // By default TanStack Query pauses mutations while offline, which left
    // the Post button spinning and the queue below never reached.
    networkMode: 'always',
    // Takes the form as it was when Post was tapped, so everything after
    // (the queue, and Share on the result screen) uses what was posted.
    mutationFn: async (
      submitted: ReviewFormState
    ): Promise<{
      queued: boolean;
      retryingPhotoCount: number;
      rejectedPhotoCount: number;
      reviewId?: string;
    }> => {
      const targetId = target.data!.id!;

      if (isEditing) {
        // Full-replace PUT with no Idempotency-Key support — editing stays
        // online-only rather than growing the offline queue a third job type.
        if (!(await isConnected())) throw new Error('offline');
        const result = await submitReviewEdit(reviewId!, targetId, submitted, hydratedVersion!);
        if (result.photos.retryable.length > 0) {
          // The edit is saved; only new photos need another attempt. A job
          // with a reviewId skips creation and just uploads them.
          await enqueueReviewSubmission({
            targetId,
            form: submitted,
            idempotencyKey,
            reviewId,
            pendingPhotoUris: result.photos.retryable,
          });
        }
        return {
          queued: false,
          retryingPhotoCount: result.photos.retryable.length,
          rejectedPhotoCount: result.photos.rejected,
          reviewId,
        };
      }

      if (!(await isConnected())) {
        await enqueueReviewSubmission({ targetId, form: submitted, idempotencyKey });
        return { queued: true, retryingPhotoCount: 0, rejectedPhotoCount: 0 };
      }

      try {
        const result = await submitReview(targetId, submitted, idempotencyKey);
        if (result.photos.retryable.length > 0) {
          // The review itself is live; only the photos need another attempt.
          await enqueueReviewSubmission({
            targetId,
            form: submitted,
            idempotencyKey,
            reviewId: result.reviewId,
            pendingPhotoUris: result.photos.retryable,
          });
        }
        return {
          queued: false,
          retryingPhotoCount: result.photos.retryable.length,
          rejectedPhotoCount: result.photos.rejected,
          reviewId: result.reviewId,
        };
      } catch (err) {
        if (err instanceof ApiError) throw err; // a real rejection — nothing offline retry can fix
        // Network dropped mid-attempt — the review may or may not have been
        // created; queuing a fresh attempt is safe either way because the
        // Idempotency-Key makes a duplicate POST /reviews a no-op.
        await enqueueReviewSubmission({ targetId, form: submitted, idempotencyKey });
        return { queued: true, retryingPhotoCount: 0, rejectedPhotoCount: 0 };
      }
    },
    onSuccess: (result) => {
      if (!result.queued) {
        successFeedback();
        invalidateReviewCaches(target.data!.id!, result.reviewId);
      }
      // Submitted or queued: the draft has served its purpose. Its photos
      // now belong to the upload, so they're kept.
      if (!isEditing && userId && targetId) clearDraft(userId, targetId).catch(() => undefined);
    },
  });

  // Autosave, debounced. Paused while submitting and after success so a late
  // save can't resurrect a draft that was just cleared.
  useEffect(() => {
    if (isEditing || draftState !== 'ready' || !userId || !targetId || submit.isPending || submit.isSuccess) return;
    const timer = setTimeout(() => saveDraft(userId, targetId, form, step).catch(() => undefined), 500);
    return () => clearTimeout(timer);
  }, [isEditing, draftState, userId, targetId, form, step, submit.isPending, submit.isSuccess]);

  const screenOptions = {
    title: isEditing ? t('nav.editReview') : t('nav.writeReview'),
    headerShadowVisible: false,
    headerStyle: { backgroundColor: theme.background },
  };

  const loading = (
    <ThemedView style={styles.centered}>
      <Stack.Screen options={screenOptions} />
      <ActivityIndicator accessibilityLabel={t('common.loading')} />
    </ThemedView>
  );

  if (target.isPending || (isEditing && existingReview.isPending)) return loading;

  if (target.isError || !target.data?.id || (isEditing && (existingReview.isError || !existingReview.data))) {
    const failed = target.isError || !target.data?.id ? target : existingReview;
    return (
      <ThemedView style={styles.container}>
        <Stack.Screen options={screenOptions} />
        <View style={styles.loadError}>
          <ThemedText type="headline">
            {t(failed === target ? 'review.loadTargetFailed' : 'review.loadReviewFailed')}
          </ThemedText>
        </View>
        <QueryError onRetry={() => failed.refetch()} retrying={failed.isFetching} />
      </ThemedView>
    );
  }

  // After the error check: the draft lookup waits for the place's id.
  if (draftState === 'checking') return loading;

  const placeName = target.data.name ?? t('common.unnamed');

  if (draftState === 'prompt' && foundDraft) {
    return (
      <>
        <Stack.Screen options={screenOptions} />
        <ReviewStatus
          icon="pencil"
          title={t('review.draftTitle')}
          actions={
            <>
              <Button title={t('review.draftResume')} onPress={resumeDraft} />
              <Button title={t('review.draftStartOver')} variant="secondary" onPress={startOver} />
            </>
          }>
          <ReviewStatusText>
            {t('review.draftSavedFor', { name: placeName, when: formatRelative(new Date(foundDraft.savedAt)) })}
          </ReviewStatusText>
        </ReviewStatus>
      </>
    );
  }

  if (submit.isSuccess) {
    const { queued, reviewId: postedId, retryingPhotoCount, rejectedPhotoCount } = submit.data;
    return (
      <>
        <Stack.Screen options={{ ...screenOptions, headerBackVisible: false, gestureEnabled: false }} />
        <ReviewStatus
          icon={queued ? 'clock' : 'check'}
          tone={queued ? 'neutral' : 'done'}
          title={t(queued ? 'review.queuedTitle' : isEditing ? 'review.updatedTitle' : 'review.thanksTitle')}
          actions={
            <>
              {postedId && !queued ? (
                // Telegram sharing is the main way people find places here; the
                // link opens the public review page (or the app, if installed).
                <Button
                  title={t('review.shareYours')}
                  icon="share"
                  onPress={() =>
                    shareReview(
                      {
                        id: postedId,
                        title: submit.variables.title,
                        body: submit.variables.body,
                        overall_rating: submit.variables.overallRating,
                      },
                      placeName
                    ).catch(() => undefined)
                  }
                />
              ) : null}
              {postedId ? (
                <Button
                  title={t('evidence.addButton')}
                  icon="receipt"
                  variant="secondary"
                  onPress={() => router.replace(`/review/${postedId}/evidence`)}
                />
              ) : null}
              <Button
                // Goes back to wherever the form was opened from: the place,
                // or for an edit possibly the profile's reviews, hence "Done".
                // Going back (not pushing the place) avoids stacking a second
                // copy of it; its data was just refreshed.
                title={isEditing ? t('common.done') : t('review.backToPlace')}
                variant={postedId ? 'ghost' : 'primary'}
                onPress={() =>
                  router.canGoBack() ? router.back() : router.replace(`/target/${idOrSlug}`)
                }
              />
            </>
          }>
          <ReviewStatusText>
            {queued ? t('review.queuedBody') : t('review.liveBody', { name: placeName })}
          </ReviewStatusText>
          {retryingPhotoCount > 0 ? (
            <ReviewStatusText>{t('review.photosRetrying', { count: retryingPhotoCount })}</ReviewStatusText>
          ) : null}
          {rejectedPhotoCount > 0 ? (
            <ReviewStatusText>{t('review.photosRejected', { count: rejectedPhotoCount })}</ReviewStatusText>
          ) : null}
          {postedId ? <ReviewStatusText>{t('evidence.addProofPrompt')}</ReviewStatusText> : null}
        </ReviewStatus>
      </>
    );
  }

  const canProceed = canProceedFromStep(step, form, criteriaGate(criteria, form.criterionScores));

  const submitError = submit.error
    ? submit.error instanceof ApiError && submit.error.code === 'cooldown_active'
      ? t('errors.reviewCooldown')
      : submit.error instanceof ApiError && submit.error.code === 'rate_limited'
        ? t('errors.reviewRateLimited')
        : submit.error instanceof ApiError && submit.error.code === 'precondition_failed'
          ? t('errors.reviewStale')
          : submit.error instanceof ApiError && submit.error.code === 'validation_failed'
            ? (Object.values(submit.error.details ?? {})[0] ?? submit.error.message)
            : submit.error instanceof Error && submit.error.message === 'offline'
              ? t('errors.reviewOffline')
              : t('errors.reviewGeneric')
    : undefined;
  const isLastStep = step === REVIEW_STEP_COUNT - 1;

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={screenOptions} />
      {/* The app draws edge to edge, so the window doesn't shrink for the
          keyboard: this lifts the form instead, keeping the field being
          typed in and the Back/Next bar above it. */}
      <View
        ref={formRef}
        style={styles.container}
        onLayout={() => formRef.current?.measureInWindow((_x, y) => setFormTop(y))}>
        <KeyboardAvoidingView style={styles.container} behavior="padding" keyboardVerticalOffset={formTop - bottomInset}>
          <SafeAreaView style={styles.container} edges={['bottom']}>
            <ReviewFormHeader
              placeName={placeName}
              coverUrl={target.data.cover_url}
              categoryCode={category?.code}
              step={step}
            />

            <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
              {step === 0 ? (
                <RatingStep value={form.overallRating} onChange={(rating) => update('overallRating', rating)} />
              ) : step === 1 ? (
                <CriteriaStep
                  categoryId={target.data.category_id}
                  scores={form.criterionScores}
                  onChange={(code, rating) => update('criterionScores', { ...form.criterionScores, [code]: rating })}
                />
              ) : step === 2 ? (
                <TextPhotoStep
                  rating={form.overallRating}
                  title={form.title}
                  body={form.body}
                  photos={form.photos}
                  onChangeTitle={(title) => update('title', title)}
                  onChangeBody={(body) => update('body', body)}
                  onChangePhotos={(photos) => update('photos', photos)}
                />
              ) : (
                <View style={styles.detailsStep}>
                  <ContextStep
                    experienceDate={form.experienceDate}
                    discoverySource={form.discoverySource}
                    expectationMatch={form.expectationMatch}
                    pricePaid={form.pricePaid}
                    onChangeExperienceDate={(value) => update('experienceDate', value)}
                    onChangeDiscoverySource={(value) => update('discoverySource', value)}
                    onChangeExpectationMatch={(value) => update('expectationMatch', value)}
                    onChangePricePaid={(value) => update('pricePaid', value)}
                  />
                  <DisclosureStep
                    incentiveType={form.incentiveType}
                    materialConnection={form.materialConnection}
                    disclosureDetails={form.disclosureDetails}
                    onChangeIncentiveType={(value) => update('incentiveType', value)}
                    onChangeMaterialConnection={(value) => update('materialConnection', value)}
                    onChangeDisclosureDetails={(value) => update('disclosureDetails', value)}
                  />
                </View>
              )}
            </ScrollView>

            <View style={[styles.bar, { backgroundColor: theme.background, borderTopColor: theme.border }]}>
              {submitError ? (
                <View
                  style={[styles.error, { backgroundColor: theme.dangerContainer }]}
                  accessibilityLiveRegion="polite">
                  <Icon name="alert" size={16} color="danger" />
                  <ThemedText type="small" themeColor="danger" style={styles.errorText}>
                    {submitError}
                  </ThemedText>
                </View>
              ) : null}
              <View style={styles.buttons}>
                {step > 0 ? (
                  <Button
                    title={t('common.back')}
                    variant="secondary"
                    disabled={submit.isPending}
                    onPress={() => setStep((s) => s - 1)}
                    style={styles.backButton}
                  />
                ) : null}
                <Button
                  title={isLastStep ? (isEditing ? t('common.saveChanges') : t('review.post')) : t('common.next')}
                  onPress={isLastStep ? () => submit.mutate(form) : () => setStep((s) => s + 1)}
                  loading={isLastStep && submit.isPending}
                  disabled={!canProceed}
                  style={styles.nextButton}
                />
              </View>
            </View>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadError: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.five,
  },
  detailsStep: {
    gap: Spacing.five,
  },
  bar: {
    gap: Spacing.twoHalf,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.twoHalf,
    paddingBottom: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  error: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
    borderRadius: Radius.md,
    padding: Spacing.twoHalf,
  },
  errorText: {
    flex: 1,
  },
  buttons: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  backButton: {
    flex: 1,
  },
  nextButton: {
    flex: 2,
  },
});
