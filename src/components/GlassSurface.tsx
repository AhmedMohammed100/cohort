import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';

type Props = {
  children: React.ReactNode;
  blurTarget?: React.RefObject<React.ElementRef<typeof View> | null>;
  style?: StyleProp<ViewStyle>;
};
export function GlassSurface({ children, blurTarget, style }: Props) {
  return <BlurView blurTarget={blurTarget} blurMethod="dimezisBlurView" intensity={52} tint="light" style={[s.glass, style]}>
    <LinearGradient pointerEvents="none" colors={['rgba(255,255,255,0.74)', 'rgba(219,231,245,0.50)', 'rgba(255,255,255,0.66)']} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
    {children}
  </BlurView>;
}
// A light glass finish for cards that sit on a solid page background.
export function GlassFinish() {
  return <LinearGradient pointerEvents="none" colors={['rgba(255,255,255,0.64)', 'rgba(216,230,245,0.25)', 'rgba(255,255,255,0.36)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />;
}
const s = StyleSheet.create({
  glass: { borderRadius: 32, borderWidth: 1, borderColor: 'rgba(255,255,255,0.9)', backgroundColor: 'rgba(230,238,247,0.70)', overflow: 'hidden' },
});
