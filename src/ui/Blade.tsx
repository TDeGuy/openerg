import React, { memo, useId } from 'react';
import Svg, { ClipPath, Defs, G, Path, Rect } from 'react-native-svg';

import type { BladeSpec } from './bladePattern';
import { useTheme, type Palette } from './theme';

/** Cleaver blade on a 100 x 40 canvas: the shaft enters from the left, the tip is on the right. */
export const BLADE_PATH = 'M38 17.6 C45 15.6 49 9 58 7.4 L94 3.2 Q98.6 2.8 98.4 7.4 L96.4 33 Q96 37.4 91.6 37 L57 33.4 C48 32.4 45 24.4 38 22.4 Z';
const SHAFT = 'M0 18.4 L42 17.4 L42 22.6 L0 21.6 Z';

/** A painted oar blade. The pattern shows what kind of piece it was (see bladePattern.ts). */
export const Blade = memo(function Blade({ pattern, count = 3, width = 64, palette }: BladeSpec & { width?: number; /** Defaults to the current kit. */ palette?: Palette }) {
  const current = useTheme();
  const t = palette ?? current;
  const id = `blade${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <Svg width={width} height={width * 0.4} viewBox="0 0 100 40">
      <Defs>
        <ClipPath id={id}>
          <Path d={BLADE_PATH} />
        </ClipPath>
      </Defs>
      <Path d={SHAFT} fill={t.textFaint} />
      <Path d={BLADE_PATH} fill={t.accent} />
      <G clipPath={`url(#${id})`}>
        {pattern === 'tip' ? <Rect x={78} y={0} width={24} height={40} fill={t.paint2} /> : null}
        {pattern === 'band' ? <Rect x={64} y={0} width={17} height={40} fill={t.paint2} /> : null}
        {pattern === 'chevrons'
          ? Array.from({ length: count }, (_, i) => {
              const x = 90 - i * 11.5;
              return <Path key={i} d={`M${x - 9} -2 L${x} 20 L${x - 9} 42`} stroke={t.paint2} strokeWidth={5} fill="none" />;
            })
          : null}
      </G>
    </Svg>
  );
});
