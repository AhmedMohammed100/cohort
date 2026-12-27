import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Pressable, type PressableProps, type ViewStyle, type StyleProp } from 'react-native';
import { GlassFinish } from './GlassSurface';

function useReducedMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (live) setReduced(value); });
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => { live = false; listener.remove(); };
  }, []);
  return reduced;
}

export function MotionPressable({ style, onPressIn, onPressOut, children, ...props }: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> }) {
  const scale = useRef(new Animated.Value(1)).current;
  const reduced = useReducedMotion();
  const animate = (value: number) => {
    if (reduced) return;
    Animated.spring(scale, { toValue: value, useNativeDriver: true, stiffness: 340, damping: 25, mass: 0.55 }).start();
  };
  return <Animated.View style={[{ borderRadius: 12, backgroundColor: 'rgba(214,230,247,0.5)', shadowColor: '#486888', shadowOpacity: 0.18, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 2 }, style, { transform: [{ scale }] }]}>
    <Pressable {...props} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, overflow: 'hidden', borderRadius: 12 }} onPressIn={e => { animate(0.96); onPressIn?.(e); }} onPressOut={e => { animate(1); onPressOut?.(e); }}>
      <GlassFinish />{typeof children === 'function' ? children({ pressed: false }) : children}
    </Pressable>
  </Animated.View>;
}

export function ScreenTransition({ children }: { children: React.ReactNode }) {
  const progress = useRef(new Animated.Value(0)).current;
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) { progress.setValue(1); return; }
    progress.setValue(0);
    const animation = Animated.timing(progress, { toValue: 1, duration: 260, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [progress, reduced]);
  return <Animated.View style={{ flex: 1, opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [9, 0] }) }] }}>{children}</Animated.View>;
}
