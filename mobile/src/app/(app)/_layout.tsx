import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/context';
import { PendingIntentRunner } from '@/auth/pending-intent-runner';
import { OfflineQueueProcessor } from '@/features/reviews/offline-queue-processor';
import { PushRegistration } from '@/features/push/push-registration';

// A shared link opened from a cold start (App Links → /t/…, /r/…) lands on
// a stack screen with nothing under it; anchoring the tabs beneath gives it
// a back button to Home instead of a dead end.
export const unstable_settings = {
  anchor: '(tabs)',
};

export default function AppLayout() {
  const { t } = useTranslation();
  const { status } = useAuth();
  const signedIn = status === 'signedIn';
  return (
    <>
      <PendingIntentRunner />
      {/* Only mounted while signed in — a queued job or a device
          registration both belong to whoever is signed in when they
          happen. */}
      {signedIn ? (
        <>
          <OfflineQueueProcessor />
          <PushRegistration />
        </>
      ) : null}
      {/* iOS titles the back button with the previous screen's title, and the
          tabs have none of their own, so it read (and VoiceOver spoke)
          "(tabs)". A fixed title, shown as the chevron alone, matches Android. */}
      <Stack screenOptions={{ headerBackTitle: t('common.back'), headerBackButtonDisplayMode: 'minimal' }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="target/[idOrSlug]/index" options={{ title: '' }} />
        <Stack.Screen name="category/[id]" options={{ title: '' }} />
        <Stack.Screen name="t/[slug]" options={{ headerShown: false }} />
        <Stack.Screen name="r/[id]" options={{ title: '' }} />
        <Stack.Screen name="map" options={{ title: t('nav.map') }} />
        {/* Kept on the device, so it needs no account. */}
        <Stack.Screen name="saved" options={{ title: t('nav.saved') }} />
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="target/[idOrSlug]/review" options={{ title: t('nav.writeReview') }} />
          <Stack.Screen name="review/[id]/evidence" options={{ title: t('nav.addEvidence') }} />
          <Stack.Screen name="review/[id]/report" options={{ title: t('nav.reportReview') }} />
          <Stack.Screen name="target/[idOrSlug]/report" options={{ title: t('nav.reportPlace') }} />
          <Stack.Screen name="target/[idOrSlug]/claim" options={{ title: t('nav.claimPlace') }} />
          <Stack.Screen name="add-place" options={{ title: t('nav.addPlace') }} />
          <Stack.Screen name="businesses/index" options={{ title: t('nav.yourBusinesses') }} />
          <Stack.Screen name="businesses/[id]/index" options={{ title: t('nav.locations') }} />
          <Stack.Screen name="businesses/[id]/targets/[targetId]" options={{ title: '' }} />
          <Stack.Screen name="verify" options={{ title: t('nav.verifyEmail') }} />
          <Stack.Screen name="sessions" options={{ title: t('nav.yourDevices') }} />
          <Stack.Screen name="your-data" options={{ title: t('nav.yourData') }} />
          <Stack.Screen name="moderation/index" options={{ title: t('nav.moderation') }} />
          <Stack.Screen name="moderation/[queue]/index" options={{ title: '' }} />
          <Stack.Screen name="moderation/[queue]/[id]" options={{ title: '' }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}
