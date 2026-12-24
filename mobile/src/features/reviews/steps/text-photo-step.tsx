import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { MIN_BODY_LENGTH, writingPromptFor } from '../form-steps';
import { deletePersistedPhoto, pickAndCompressPhoto, type PhotoSource } from '../photos';
import type { PickedPhoto } from '../types';

export const MAX_PHOTOS = 5;
const MAX_BODY_LENGTH = 5000;
const TILE = 88;

export function TextPhotoStep({
  rating,
  title,
  body,
  photos,
  onChangeTitle,
  onChangeBody,
  onChangePhotos,
}: {
  rating?: number;
  title: string;
  body: string;
  photos: PickedPhoto[];
  onChangeTitle: (title: string) => void;
  onChangeBody: (body: string) => void;
  onChangePhotos: (photos: PickedPhoto[]) => void;
}) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [photoError, setPhotoError] = useState<string>();
  const prompt = writingPromptFor(rating);
  const remaining = MIN_BODY_LENGTH - body.trim().length;

  async function addPhoto(source: PhotoSource) {
    setPhotoError(undefined);
    const result = await pickAndCompressPhoto(source);
    // Only the camera asks permission; the library opens the system picker.
    if ('error' in result) setPhotoError(t('photos.cameraDenied'));
    else if ('uri' in result) onChangePhotos([...photos, { uri: result.uri }]);
  }

  return (
    <View style={styles.container}>
      {/* The prompt fits the rating given: specifics for a rave, what went
          wrong and whether it was fixed for a complaint. */}
      <View style={styles.heading}>
        <ThemedText type="subtitle" accessibilityRole="header">
          {t('review.textTitle')}
        </ThemedText>
        {prompt ? (
          <ThemedText type="small" themeColor="textSecondary" importantForAccessibility="no">
            {t(`review.prompt.${prompt}`)}
          </ThemedText>
        ) : null}
      </View>

      <View style={styles.bodyField}>
        <TextField
          label={t('review.bodyLabel')}
          value={body}
          onChangeText={onChangeBody}
          placeholder={t('review.bodyPlaceholder')}
          multiline
          maxLength={MAX_BODY_LENGTH}
          accessibilityHint={prompt ? t(`review.prompt.${prompt}`) : undefined}
          style={styles.bodyInput}
        />
        <ThemedText
          type="caption"
          themeColor={remaining > 0 ? 'textSecondary' : 'textTertiary'}
          style={styles.counter}>
          {remaining > 0 ? t('review.charsNeeded', { count: remaining }) : `${body.length}/${MAX_BODY_LENGTH}`}
        </ThemedText>
      </View>

      <TextField
        label={t('review.titleLabel')}
        value={title}
        onChangeText={onChangeTitle}
        placeholder={t('review.titlePlaceholder')}
        maxLength={120}
      />

      <View style={styles.photosField}>
        <View style={styles.photosHeading}>
          <ThemedText type="smallBold">{t('photos.sectionTitle')}</ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">
            {t('photos.count', { added: photos.length, max: MAX_PHOTOS })}
          </ThemedText>
        </View>
        <View style={styles.photosRow}>
          {photos.map((photo, index) => (
            <View key={photo.uri}>
              <Image
                source={{ uri: photo.uri }}
                cachePolicy="none"
                accessible={false}
                style={[styles.tile, { backgroundColor: theme.backgroundElement }]}
              />
              <Pressable
                onPress={() => {
                  deletePersistedPhoto(photo.uri);
                  onChangePhotos(photos.filter((_, i) => i !== index));
                }}
                accessibilityRole="button"
                accessibilityLabel={t('photos.removeNumber', { index: index + 1 })}
                hitSlop={10}
                style={[styles.remove, { backgroundColor: theme.background, borderColor: theme.borderStrong }]}>
                <Icon name="x" size={14} color="text" strokeWidth={2.6} />
              </Pressable>
            </View>
          ))}
          {photos.length < MAX_PHOTOS ? (
            <>
              {/* Reviews are mostly written at the place: taking the photo
                  there is the common case, not picking an old one. */}
              <AddTile
                icon="camera"
                label={t('photos.camera')}
                a11yLabel={t('photos.takePhoto')}
                onPress={() => addPhoto('camera')}
              />
              <AddTile
                icon="image"
                label={t('photos.gallery')}
                a11yLabel={t('photos.add')}
                onPress={() => addPhoto('library')}
              />
            </>
          ) : null}
        </View>
        {photoError ? (
          <ThemedText type="small" themeColor="danger" accessibilityLiveRegion="polite">
            {photoError}
          </ThemedText>
        ) : null}
      </View>
    </View>
  );
}

function AddTile({
  icon,
  label,
  a11yLabel,
  onPress,
}: {
  icon: IconName;
  label: string;
  a11yLabel: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      style={({ pressed }) => [
        styles.tile,
        styles.addTile,
        { borderColor: theme.borderStrong, opacity: pressed ? 0.6 : 1 },
      ]}>
      <Icon name={icon} size={22} color="text" />
      <ThemedText type="caption" numberOfLines={1}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.four,
  },
  bodyField: {
    gap: Spacing.two,
  },
  // Grows with the text up to a point, then scrolls inside itself, so the
  // line being typed stays on screen above the keyboard.
  bodyInput: {
    minHeight: 168,
    maxHeight: 260,
    paddingTop: Spacing.twoHalf,
    textAlignVertical: 'top',
    lineHeight: 22,
  },
  heading: {
    gap: Spacing.one,
  },
  counter: {
    textAlign: 'right',
  },
  photosField: {
    gap: Spacing.two,
  },
  photosHeading: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  photosRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  tile: {
    width: TILE,
    height: TILE,
    borderRadius: Radius.md,
  },
  addTile: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.one,
  },
  remove: {
    position: 'absolute',
    top: Spacing.one,
    right: Spacing.one,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
