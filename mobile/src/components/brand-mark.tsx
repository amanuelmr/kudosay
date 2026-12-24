import Svg, { Path } from 'react-native-svg';

// The green "o" from the wordmark, in a 100 x 100 box: a disc with a round
// hole and a slot from the hole down to the edge. The same geometry as
// scripts/brand-assets.py, which draws the app icon and splash from it.
const MARK_PATH = 'M41 99.183 A50 50 0 1 1 59 99.183 L59 64.588 A18 18 0 1 0 41 64.588 Z';

/** The Kudosay mark on its own: the app icon's symbol, used on the launch screen. */
export function BrandMark({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessible={false}>
      <Path d={MARK_PATH} fill={color} />
    </Svg>
  );
}
