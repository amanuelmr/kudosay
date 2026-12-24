import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, type RefObject } from 'react';
import {
  Keyboard,
  Platform,
  TextInput,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
} from 'react-native';

import { Spacing } from '@/constants/theme';

/**
 * Keeps the field being typed in clear of the keyboard on iOS.
 *
 * Android scrolls a focused field into view itself; iOS doesn't, so a field
 * low in a form (report details, a landmark, a price) ended up under the
 * keyboard. Once the keyboard is up, this scrolls just far enough to show the
 * focused field, with a little room below it.
 *
 * Spread the result onto the ScrollView. Pass `scrollRef` when the screen
 * needs the ScrollView itself too.
 */
export function useRevealFocusedField(scrollRef?: RefObject<ScrollView | null>) {
  const ownRef = useRef<ScrollView | null>(null);
  const scroll = scrollRef ?? ownRef;
  const offset = useRef(0);

  // Only while this screen is the one showing: a form left mounted under
  // another screen would otherwise scroll itself for the other's keyboard.
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'ios') return;
      const reveal = () => {
        const field = TextInput.State.currentlyFocusedInput();
        const view = scroll.current?.getNativeScrollRef();
        if (!field || !view) return;
        field.measureInWindow((_fx, fieldY, _fw, fieldHeight) => {
          view.measureInWindow((_vx, viewY, _vw, viewHeight) => {
            const hidden = fieldY + fieldHeight + Spacing.three - (viewY + viewHeight);
            if (hidden > 0) scroll.current?.scrollTo({ y: offset.current + hidden, animated: true });
          });
        });
      };
      const sub = Keyboard.addListener('keyboardDidShow', reveal);
      return () => sub.remove();
    }, [scroll])
  );

  return {
    ref: scroll,
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = event.nativeEvent.contentOffset.y;
    },
    scrollEventThrottle: 16,
  };
}
