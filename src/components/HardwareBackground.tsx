import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { G, Rect, Path, Circle } from 'react-native-svg';

export function HardwareBackground() {
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    <Svg width="100%" height="100%" viewBox="0 0 360 760" preserveAspectRatio="xMidYMid slice">
      <G stroke="#527da6" strokeWidth={1.7} fill="none" opacity={0.075} strokeLinecap="round" strokeLinejoin="round">
        <G transform="translate(30 135) rotate(-14)" opacity={0.8}>
          <Rect x={0} y={0} width={42} height={29} rx={4} /><Path d="M8 29 V39 M34 29 V39 M4 39 H38 M8 8 H34" />
        </G>
        <G transform="translate(254 278) rotate(23)" opacity={0.8}>
          <Rect x={0} y={0} width={36} height={65} rx={7} /><Path d="M11 7 H25 M13 57 H23" /><Circle cx={18} cy={31} r={9} />
        </G>
        <G transform="translate(42 590) rotate(-22)" opacity={0.8}>
          <Rect x={0} y={0} width={67} height={32} rx={5} /><Path d="M8 8 H59 M8 15 H59 M8 22 H59 M13 32 V39 M54 32 V39" />
        </G>
        <G transform="translate(153 448) rotate(18)" opacity={0.8}>
          <Rect x={0} y={0} width={28} height={50} rx={5} /><Path d="M7 0 V-12 M21 0 V-12 M6 12 H22 V28 H6 Z M9 50 V57 M19 50 V57" />
        </G>
        <G transform="translate(242 114) rotate(16)">
          <Rect x={0} y={0} width={85} height={56} rx={7} /><Rect x={7} y={7} width={71} height={40} rx={3} />
          <Path d="M0 56 L-12 68 Q-14 72 -7 72 H91 Q98 72 94 67 L85 56 M27 61 H56" />
        </G>
        <G transform="translate(8 351) rotate(-18)">
          <Rect x={0} y={0} width={62} height={62} rx={9} /><Rect x={13} y={13} width={36} height={36} rx={4} />
          <Path d="M13 -8 V0 M25 -8 V0 M37 -8 V0 M49 -8 V0 M13 62 V70 M25 62 V70 M37 62 V70 M49 62 V70 M-8 13 H0 M-8 25 H0 M-8 37 H0 M-8 49 H0 M62 13 H70 M62 25 H70 M62 37 H70 M62 49 H70" />
        </G>
        <G transform="translate(270 530) rotate(19)">
          <Rect x={0} y={0} width={64} height={73} rx={8} /><Circle cx={32} cy={30} r={20} /><Circle cx={32} cy={30} r={6} />
          <Path d="M32 10 L36 24 M52 30 L39 34 M32 50 L28 37 M12 30 L25 26 M12 61 H52" />
        </G>
      </G>
    </Svg>
  </View>;
}
