import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';

export function ActionButton({ label, icon: Icon, onPress, danger = false }: {
  label: string; icon?: LucideIcon; onPress: () => void; danger?: boolean;
}) {
  const color = danger ? '#B94E42' : '#31577D';
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.button, pressed && { opacity: 0.65 }]}>
    {Icon && <Icon size={16} color={color} strokeWidth={2} />}
    <Text style={[s.label, { color }]}>{label}</Text>
  </Pressable>;
}
const s = StyleSheet.create({
  button: { minHeight: 40, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12 },
  label: { fontSize: 13, fontWeight: '800', includeFontPadding: false },
});
