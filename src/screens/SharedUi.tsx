import React from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { styles } from '../styles';
import { GlassFinish } from '../components/GlassSurface';

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, { overflow: 'hidden' }, style]}><GlassFinish />{children}</View>;
}

export function SectionHeader({ title, trailing }: { title: string; trailing?: React.ReactNode }) {
  return <View style={styles.sectionHead}><Text style={styles.sectionTitle}>{title}</Text>{trailing}</View>;
}

export function StatusPill({ label, color = 'blue' }: { label: string; color?: 'green' | 'amber' | 'red' | 'blue' }) {
  return <Text style={[styles.pill, color === 'green' ? styles.pillGreen : color === 'amber' ? styles.pillAmber : color === 'red' ? styles.pillRed : styles.pillBlue]}>{label}</Text>;
}
