import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

export function TodayIllustration({ hasClass }: { hasClass: boolean }) {
  const float = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let loop: Animated.CompositeAnimation | undefined;
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (!live || reduced) return;
      loop = Animated.loop(Animated.sequence([
        Animated.timing(float, { toValue: 1, duration: 1800, useNativeDriver: true }),
        Animated.timing(float, { toValue: 0, duration: 1800, useNativeDriver: true }),
      ]));
      loop.start();
    });
    return () => { live = false; loop?.stop(); float.setValue(0); };
  }, [float, hasClass]);
  return <View pointerEvents="none" style={s.container}>
    <Animated.View style={{ transform: [
      { translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, hasClass ? -6 : -3] }) },
      { rotate: float.interpolate({ inputRange: [0, 1], outputRange: hasClass ? ['-3deg', '3deg'] : ['0deg', '-9deg'] }) },
    ] }}>
      <Svg width={88} height={82} viewBox="0 0 88 82">
        <Circle cx={44} cy={40} r={35} fill="rgba(255,255,255,0.08)" />
        <Circle cx={44} cy={40} r={38} stroke="rgba(210,233,255,0.23)" strokeWidth={1} fill="none" />
        <Circle cx={73} cy={18} r={2.5} fill="#d9edff" />
        <Circle cx={13} cy={58} r={1.8} fill="#b7dcff" />
        {hasClass ? <G stroke="#d9edff" strokeWidth={2} fill="none" strokeLinejoin="round">
          <Rect x={22} y={18} width={44} height={43} rx={7} /><Path d="M22 30 H66 M32 14 V23 M56 14 V23 M32 39 H42 M32 47 H53" />
          <Circle cx={61} cy={56} r={10} fill="#719bc0" /><Path d="M56 56 L60 60 L66 52" />
        </G> : <G stroke="#d9edff" strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round">
          <Path d="M53 16 C34 18 27 40 40 53 C49 62 63 59 69 49 C48 51 39 33 53 16 Z" />
          <Path d="M26 20 V29 M22 24 H30 M63 24 V32 M59 28 H67" />
        </G>}
      </Svg>
    </Animated.View>
  </View>;
}
const s = StyleSheet.create({ container: { position: 'absolute', right: 8, top: 7, opacity: 0.8 } });
