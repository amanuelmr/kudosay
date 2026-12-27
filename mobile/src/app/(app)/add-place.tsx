import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native';

import { ApiError } from '@/api/client';
import type { components } from '@/api/schema';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { FormScreen } from '@/components/form-screen';
import { Icon } from '@/components/icon';
import { QueryError } from '@/components/query-error';
import { Skeleton } from '@/components/skeleton';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { categoryIcon } from '@/features/categories/category-style';
import { useAreas, useCities, useSubmitPlace } from '@/features/places/queries';
import { ReviewStatus, ReviewStatusText } from '@/features/reviews/review-status';
import { FilterChip } from '@/features/search/filter-chip';
import { TARGET_TYPES } from '@/features/search/types';
import { categoryName } from '@/features/targets/category-name';
import { draftToHours, type HoursDraft } from '@/features/targets/opening-hours';
import { OpeningHoursEditor } from '@/features/targets/opening-hours-editor';
import { useCategories } from '@/features/targets/queries';
import { locateDevice } from '@/features/targets/use-device-location';
import { selectionFeedback, successFeedback } from '@/lib/haptics';
import i18n from '@/lib/i18n';

type TargetType = components['schemas']['TargetType'];
type LocationProblem = 'denied' | 'blocked' | 'error';

// Same bounds as the API (server/internal/targets/handler.go).
const NAME_MIN = 2;
const NAME_MAX = 160;

function localName(item: { name?: string; name_am?: string }): string {
  return (i18n.language === 'am' && item.name_am) || item.name || '';
}

export default function AddPlaceScreen() {
  const params = useLocalSearchParams<{ name?: string; category?: string }>();
  const { t } = useTranslation();
  const theme = useTheme();
  const categories = useCategories();
  const cities = useCities();
  const submit = useSubmitPlace();

  const [name, setName] = useState(params.name ?? '');
  const [categoryId, setCategoryId] = useState<string | undefined>(params.category || undefined);
  const [type, setType] = useState<TargetType>('business');
  const [cityId, setCityId] = useState<string>();
  const [areaId, setAreaId] = useState<string>();
  const [address, setAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [floor, setFloor] = useState('');
  const [hoursDraft, setHoursDraft] = useState<HoursDraft>({});
  const [coords, setCoords] = useState<{ latitude: number; longitude: number }>();
  const [locating, setLocating] = useState(false);
  const [locationProblem, setLocationProblem] = useState<LocationProblem>();
  const areas = useAreas(cityId);
  const screenOptions = { headerShadowVisible: false, headerStyle: { backgroundColor: theme.background } };

  const trimmed = name.trim();
  const nameOk = trimmed.length >= NAME_MIN && trimmed.length <= NAME_MAX;
  const week = draftToHours(hoursDraft);
  const canSubmit = nameOk && !!categoryId && !!week;
  const missing = canSubmit
    ? undefined
    : nameOk && categoryId
      ? t('hours.invalid')
      : !nameOk && !categoryId
        ? t('places.needNameAndCategory')
        : !nameOk
          ? t('places.needName')
          : t('places.needCategory');

  async function locateHere() {
    if (locating) return;
    setLocating(true);
    setLocationProblem(undefined);
    const state = await locateDevice();
    setLocating(false);
    if (state.status === 'ready') {
      selectionFeedback();
      setCoords({ latitude: state.latitude, longitude: state.longitude });
    } else {
      setLocationProblem(state.status === 'denied' || state.status === 'blocked' ? state.status : 'error');
    }
  }

  function onSubmit() {
    if (!canSubmit || submit.isPending) return;
    submit.mutate(
      {
        name: trimmed,
        category_id: categoryId!,
        target_type: type,
        city_id: cityId,
        area_id: areaId,
        address_text: address.trim() || undefined,
        landmark: landmark.trim() || undefined,
        floor: floor.trim() || undefined,
        opening_hours: week?.hours,
        latitude: coords?.latitude,
        longitude: coords?.longitude,
      },
      { onSuccess: () => successFeedback() }
    );
  }

  if (submit.isSuccess) {
    return (
      <>
        <Stack.Screen options={{ ...screenOptions, headerBackVisible: false }} />
        <ReviewStatus
          icon="check"
          tone="done"
          title={t('places.submittedTitle')}
          actions={<Button title={t('common.done')} onPress={() => router.back()} />}>
          <ReviewStatusText>{t('places.submittedBody')}</ReviewStatusText>
        </ReviewStatus>
      </>
    );
  }

  const error = submit.error
    ? submit.error instanceof ApiError && submit.error.status === 429
      ? t('places.rateLimited')
      : submit.error instanceof ApiError && submit.error.status === 422
        ? t('errors.validation')
        : t('errors.generic')
    : undefined;

  return (
    <>
      <Stack.Screen options={screenOptions} />
      <FormScreen
        error={error}
        footer={
          <View style={[styles.flex, styles.footer]}>
            {missing ? (
              <ThemedText type="caption" themeColor="textSecondary" style={styles.center}>
                {missing}
              </ThemedText>
            ) : null}
            <Button
              title={t('places.submit')}
              icon="plus"
              onPress={onSubmit}
              disabled={!canSubmit}
              // Says why it can't be pressed yet, the line above it.
              accessibilityHint={missing}
              loading={submit.isPending}
            />
          </View>
        }>
        <View style={styles.container}>
          <View style={styles.heading}>
            <ThemedText type="subtitle" accessibilityRole="header">
              {t('places.heading')}
            </ThemedText>
            <ThemedText themeColor="textSecondary">{t('places.intro')}</ThemedText>
          </View>

          <Group title={t('places.aboutTitle')}>
            <TextField
              label={t('places.name')}
              value={name}
              onChangeText={setName}
              maxLength={NAME_MAX}
              autoCapitalize="words"
              // Most names are local proper nouns that iOS "corrects" away
              // (Tomoca → Tonics).
              autoCorrect={false}
              returnKeyType="done"
            />

            <Field label={t('search.category')}>
              {/* Paused: offline, so it would wait forever; offer the retry. */}
              {categories.isPending && categories.fetchStatus !== 'paused' ? (
                <View
                  style={styles.chips}
                  accessible
                  accessibilityRole="progressbar"
                  accessibilityLabel={t('common.loading')}>
                  {[96, 72, 110, 84, 64].map((width, i) => (
                    <Skeleton key={i} width={width} height={36} radius={Radius.full} />
                  ))}
                </View>
              ) : categories.isError || categories.isPending ? (
                <QueryError onRetry={() => categories.refetch()} retrying={categories.isRefetching} />
              ) : (
                <View style={styles.chips}>
                  {(categories.data ?? []).map((category) => (
                    <FilterChip
                      key={category.id}
                      label={categoryName(category) ?? ''}
                      icon={categoryIcon(category.code)}
                      selected={categoryId === category.id}
                      onPress={() => setCategoryId(category.id)}
                    />
                  ))}
                </View>
              )}
            </Field>

            <Field label={t('places.typeLabel')}>
              <View style={styles.chips}>
                {TARGET_TYPES.map((value) => (
                  <FilterChip
                    key={value}
                    label={t(`search.type.${value}`)}
                    selected={type === value}
                    onPress={() => setType(value)}
                  />
                ))}
              </View>
            </Field>
          </Group>

          <Group title={t('places.whereTitle')} note={t('places.whereNote')}>
            {(cities.data ?? []).length > 0 ? (
              <Field label={t('places.city')}>
                <View style={styles.chips}>
                  {(cities.data ?? []).map((city) => (
                    <FilterChip
                      key={city.id}
                      label={localName(city)}
                      selected={cityId === city.id}
                      onPress={() => {
                        setCityId(city.id === cityId ? undefined : city.id);
                        setAreaId(undefined);
                      }}
                    />
                  ))}
                </View>
              </Field>
            ) : null}

            {cityId && (areas.data ?? []).length > 0 ? (
              <Field label={t('places.area')}>
                <View style={styles.chips}>
                  {(areas.data ?? []).map((area) => (
                    <FilterChip
                      key={area.id}
                      label={localName(area)}
                      selected={areaId === area.id}
                      onPress={() => setAreaId(area.id === areaId ? undefined : area.id)}
                    />
                  ))}
                </View>
              </Field>
            ) : null}

            <TextField
              label={t('places.address')}
              value={address}
              onChangeText={setAddress}
              maxLength={300}
              autoCorrect={false}
            />

            <TextField
              label={t('places.landmark')}
              placeholder={t('places.landmarkPlaceholder')}
              value={landmark}
              onChangeText={setLandmark}
              maxLength={200}
              autoCorrect={false}
            />

            <TextField
              label={t('places.floor')}
              placeholder={t('places.floorPlaceholder')}
              value={floor}
              onChangeText={setFloor}
              maxLength={10}
              autoCapitalize="characters"
              autoCorrect={false}
            />

            <Card flush>
              <Pressable
                onPress={locateHere}
                disabled={locating}
                accessibilityRole="button"
                accessibilityState={{ busy: locating }}
                accessibilityLabel={
                  coords
                    ? `${t('places.locationSet')}. ${t('places.locationUpdate')}`
                    : `${t('places.useLocation')}. ${t('places.locationBody')}`
                }
                style={({ pressed }) => [styles.locationRow, pressed && styles.pressed]}>
                <View
                  style={[
                    styles.locationIcon,
                    { backgroundColor: coords ? theme.primaryContainer : theme.backgroundElement },
                  ]}>
                  <Icon
                    name={coords ? 'check' : 'locate'}
                    size={20}
                    color={coords ? 'onPrimaryContainer' : 'textSecondary'}
                  />
                </View>
                <View style={styles.flex}>
                  <ThemedText type="smallBold">
                    {coords ? t('places.locationSet') : t('places.useLocation')}
                  </ThemedText>
                  <ThemedText type="caption" themeColor="textSecondary">
                    {coords ? t('places.locationUpdate') : t('places.locationBody')}
                  </ThemedText>
                </View>
                {locating ? <ActivityIndicator size="small" color={theme.textSecondary} /> : null}
              </Pressable>
              {/* Hidden while locating, so a fix that lands after it can't undo it. */}
              {coords && !locating ? (
                <Pressable
                  onPress={() => {
                    setCoords(undefined);
                    setLocationProblem(undefined);
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.removeRow,
                    { borderTopColor: theme.border },
                    pressed && styles.pressed,
                  ]}>
                  <ThemedText type="small" themeColor="textSecondary">
                    {t('places.locationRemove')}
                  </ThemedText>
                </Pressable>
              ) : null}
            </Card>
            {locationProblem ? (
              <View style={styles.problem}>
                <ThemedText type="small" themeColor="textSecondary">
                  {coords ? `${t('places.locationKept')} ` : ''}
                  {locationProblem === 'denied'
                    ? t('places.locationDenied')
                    : locationProblem === 'blocked'
                      ? t('places.locationBlocked')
                      : t('nearMe.errorBody')}
                </ThemedText>
                {locationProblem === 'blocked' ? (
                  <Button
                    title={t('nearMe.openSettings')}
                    variant="ghost"
                    size="medium"
                    onPress={() => Linking.openSettings()}
                    style={styles.settings}
                  />
                ) : null}
              </View>
            ) : null}
          </Group>

          <Group title={t('hours.title')} note={t('hours.editorNote')}>
            <OpeningHoursEditor value={hoursDraft} onChange={setHoursDraft} />
          </Group>
        </View>
      </FormScreen>
    </>
  );
}

/** A titled part of the form. */
function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <View style={styles.groupHeader}>
        <ThemedText type="headline" accessibilityRole="header">
          {title}
        </ThemedText>
        {note ? (
          <ThemedText type="small" themeColor="textSecondary">
            {note}
          </ThemedText>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** A label over a set of chips. */
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <ThemedText type="smallBold">{label}</ThemedText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.five,
    paddingTop: Spacing.two,
  },
  heading: {
    gap: Spacing.two,
  },
  group: {
    gap: Spacing.three,
  },
  groupHeader: {
    gap: Spacing.one,
  },
  field: {
    gap: Spacing.two,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
    padding: Spacing.three,
    minHeight: 64,
  },
  locationIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.twoHalf,
    minHeight: 44,
    justifyContent: 'center',
  },
  problem: {
    gap: Spacing.one,
  },
  settings: {
    alignSelf: 'flex-start',
  },
  pressed: {
    opacity: 0.7,
  },
  footer: {
    gap: Spacing.two,
  },
  center: {
    textAlign: 'center',
  },
  flex: {
    flex: 1,
  },
});
