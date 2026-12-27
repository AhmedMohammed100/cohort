import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { MotionPressable } from './Motion';
import type { LucideIcon } from 'lucide-react-native';

export function ActionButton({ label, icon: Icon, onPress, danger = false }: {
  label: string; icon?: LucideIcon; onPress: () => void; danger?: boolean;
}) {
  const color = danger ? '#B94E42' : '#31577D';
  return <MotionPressable accessibilityRole="button" onPress={onPress} style={s.button}>
    {Icon && <Icon size={16} color={color} strokeWidth={2} />}
    <Text style={[s.label, { color }]}>{label}</Text>
  </MotionPressable>;
}
const s = StyleSheet.create({
  button: { minHeight: 40, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12 },
  label: { fontSize: 13, fontWeight: '800', includeFontPadding: false },
});
