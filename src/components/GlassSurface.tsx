import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';

type Props = {
  children: React.ReactNode;
  blurTarget?: React.RefObject<React.ElementRef<typeof View> | null>;
  style?: StyleProp<ViewStyle>;
};
export const raisedGlass: ViewStyle = {
  backgroundColor: 'rgba(231,241,253,0.94)', borderColor: 'rgba(255,255,255,0.98)', borderWidth: 1,
  shadowColor: '#45688c', shadowOpacity: 0.24, shadowRadius: 9,
  shadowOffset: { width: 0, height: 4 }, elevation: 4,
};
export function RaisedGlass({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[raisedGlass, { borderRadius: 18 }, style]}>
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 17, overflow: 'hidden' }]}><GlassFinish /></View>
    {children}
  </View>;
}
export function GlassSurface({ children, blurTarget, style }: Props) {
  return <BlurView blurTarget={blurTarget} blurMethod="dimezisBlurView" intensity={60} tint="light" style={[s.glass, style]}>
    <LinearGradient pointerEvents="none" colors={['rgba(255,255,255,0.66)', 'rgba(206,225,246,0.30)', 'rgba(166,199,231,0.24)', 'rgba(248,252,255,0.56)']} locations={[0, 0.22, 0.68, 1]} start={{ x: 0.05, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
    {children}
  </BlurView>;
}
// A light glass finish for cards that sit on a solid page background.
export function GlassFinish() {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, s.finishClip]}>
    <LinearGradient pointerEvents="none" colors={['rgba(255,255,255,0.58)', 'rgba(203,222,242,0.22)', 'rgba(255,255,255,0.38)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
  </View>;
}
const s = StyleSheet.create({
  glass: { borderRadius: 32, borderWidth: 1, borderColor: 'rgba(255,255,255,0.92)', backgroundColor: 'rgba(211,228,246,0.40)', overflow: 'hidden' },
  finishClip: { borderRadius: 999, overflow: 'hidden' },
});
