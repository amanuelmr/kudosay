import { Camera, GeoJSONSource, Layer, Map, type CameraRef } from '@maplibre/maplibre-react-native';
import { onlineManager } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { components } from '@/api/schema';
import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { DEFAULT_CENTER, DEFAULT_ZOOM, MAX_PLACES, type Bounds } from '@/features/map/viewport';
import { categoryName } from '@/features/targets/category-name';
import { useCategories, useTargetsInBounds } from '@/features/targets/queries';
import { useTheme } from '@/hooks/use-theme';

const MAP_STYLE = 'https://tiles.openfreemap.org/styles/positron';
/** Roughly what a phone shows at the default zoom, used until the map reports its own. */
const INITIAL_BOUNDS: Bounds = [38.66, 8.93, 38.82, 9.13];
const REGION_DEBOUNCE_MS = 400;

export default function MapScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { category } = useLocalSearchParams<{ category?: string }>();
  const camera = useRef<CameraRef>(null);
  const debounce = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [bounds, setBounds] = useState(INITIAL_BOUNDS);
  const [selectedId, setSelectedId] = useState<string>();
  const [styleFailed, setStyleFailed] = useState(false);
  // Changing the key remounts the map, which loads the style again.
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState({ center: DEFAULT_CENTER, zoom: DEFAULT_ZOOM });
  const online = useSyncExternalStore(
    (onChange) => onlineManager.subscribe(onChange),
    () => onlineManager.isOnline()
  );
  const places = useTargetsInBounds(bounds, category);

  useEffect(() => () => clearTimeout(debounce.current), []);

  useEffect(
    () =>
      onlineManager.subscribe((isOnline) => {
        if (!isOnline || !styleFailed) return;
        setStyleFailed(false);
        setAttempt((n) => n + 1);
      }),
    [styleFailed]
  );

  // Moves to the user only if they already allowed location; opening the map never prompts.
  useEffect(() => {
    let active = true;
    (async () => {
      const permission = await Location.getForegroundPermissionsAsync();
      if (!permission.granted) return;
      const position = await Location.getLastKnownPositionAsync();
      if (active && position) {
        camera.current?.jumpTo({ center: [position.coords.longitude, position.coords.latitude], zoom: 14 });
      }
    })().catch(() => {}); // no fix: stay on Addis Ababa
    return () => {
      active = false;
    };
  }, []);

  const markers = (places.data ?? []).filter(
    (place) => place.id && place.latitude != null && place.longitude != null
  );
  const selected = markers.find((place) => place.id === selectedId);

  const message = !online
    ? t('map.offline')
    : styleFailed || places.isError
      ? t('map.loadFailed')
      : places.clamped
        ? t('map.zoomIn')
        : places.isSuccess && !places.isPlaceholderData && markers.length === 0
          ? t('map.empty')
          : markers.length >= MAX_PLACES
            ? t('map.more')
            : undefined;

  return (
    <View style={styles.container}>
      <Map
        key={attempt}
        style={styles.container}
        mapStyle={MAP_STYLE}
        logo={false}
        // Credit is shown as text below, where it needs no tap to read.
        attribution={false}
        touchPitch={false}
        onPress={() => setSelectedId(undefined)}
        onDidFailLoadingMap={() => setStyleFailed(true)}
        onDidFinishLoadingMap={() => setStyleFailed(false)}
        onRegionDidChange={(event) => {
          const { bounds: next, center, zoom } = event.nativeEvent;
          clearTimeout(debounce.current);
          debounce.current = setTimeout(() => {
            setBounds(next);
            // Where a remounted map picks up again.
            setView({ center, zoom });
          }, REGION_DEBOUNCE_MS);
        }}>
        <Camera ref={camera} initialViewState={view} />
        <GeoJSONSource
          id="places"
          data={{
            type: 'FeatureCollection',
            features: markers.map((place) => ({
              type: 'Feature',
              properties: { id: place.id },
              geometry: { type: 'Point', coordinates: [place.longitude!, place.latitude!] },
            })),
          }}
          onPress={(event) => {
            event.stopPropagation();
            setSelectedId(event.nativeEvent.features[0]?.properties?.id);
          }}>
          {/* The basemap is light in both themes, so the dots are too. */}
          <Layer
            id="place-dots"
            type="circle"
            paint={{
              'circle-radius': ['case', ['==', ['get', 'id'], selectedId ?? ''], 11, 7],
              'circle-color': Colors.light.primaryText,
              'circle-stroke-color': Colors.light.background,
              'circle-stroke-width': 2,
            }}
          />
        </GeoJSONSource>
      </Map>

      {message ? (
        <View style={[styles.banner, { backgroundColor: theme.background }]} accessibilityLiveRegion="polite">
          <ThemedText type="small">{message}</ThemedText>
        </View>
      ) : null}

      <View style={[styles.bottom, { bottom: insets.bottom + Spacing.two }]} pointerEvents="box-none">
        {selected ? <PlaceCard place={selected} onClose={() => setSelectedId(undefined)} /> : null}
        <Pressable
          accessibilityRole="link"
          onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright')}
          style={[styles.attribution, { backgroundColor: theme.background }]}>
          <ThemedText type="caption" themeColor="textSecondary">
            OpenFreeMap © OpenMapTiles Data from OpenStreetMap
          </ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

function PlaceCard({ place, onClose }: { place: components['schemas']['Target']; onClose: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const categories = useCategories();
  const name = place.name ?? t('common.unnamed');
  const category = categoryName(categories.data?.find((c) => c.id === place.category_id));
  const rating = place.average_rating ?? null;
  const ratingLabel =
    rating != null
      ? t('rating.summary', { rating: rating.toFixed(1), count: place.review_count ?? 0 })
      : t('rating.notYetRated');

  return (
    <View style={[styles.card, { backgroundColor: theme.background }]}>
      <Pressable
        style={styles.cardBody}
        accessibilityRole="button"
        accessibilityLabel={[name, category, ratingLabel].filter(Boolean).join('. ')}
        onPress={() => router.push(`/target/${place.slug ?? place.id}`)}>
        <ThemedText type="headline" numberOfLines={1}>
          {name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
          {[category, ratingLabel].filter(Boolean).join(' · ')}
        </ThemedText>
      </Pressable>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('map.close')} hitSlop={12}>
        <Icon name="x" size={20} color="textSecondary" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  banner: {
    position: 'absolute',
    top: Spacing.three,
    alignSelf: 'center',
    maxWidth: '90%',
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    elevation: 3,
  },
  bottom: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    gap: Spacing.two,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.lg,
    elevation: 4,
  },
  cardBody: {
    flex: 1,
    gap: 3,
  },
  attribution: {
    alignSelf: 'flex-start',
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
});
