import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { localDateKey } from '../constants';

export function DatePicker({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  const [month, setMonth] = useState(() => {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + 'T12:00:00') : new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const offset = (month.getDay() + 6) % 7;
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const move = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  return <View style={{ backgroundColor: '#f7faff', borderRadius: 16, padding: 10 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Pressable accessibilityLabel="Previous month" onPress={() => move(-1)} style={{ padding: 10 }}><Text>‹</Text></Pressable>
      <Text style={{ color: '#263f58', fontWeight: '700' }}>{month.toLocaleDateString([], { month: 'long', year: 'numeric' })}</Text>
      <Pressable accessibilityLabel="Next month" onPress={() => move(1)} style={{ padding: 10 }}><Text>›</Text></Pressable>
    </View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {['M','T','W','T','F','S','S'].map((d, i) => <Text key={i} style={{ width: '14.2857%', textAlign: 'center', color: '#64788c', paddingVertical: 5 }}>{d}</Text>)}
      {Array.from({ length: offset }, (_, i) => <View key={'empty' + i} style={{ width: '14.2857%', height: 34 }} />)}
      {Array.from({ length: count }, (_, i) => {
        const key = localDateKey(new Date(month.getFullYear(), month.getMonth(), i + 1));
        return <Pressable key={key} accessibilityState={{ selected: key === value }} onPress={() => onChange(key)} style={{ width: '14.2857%', height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: key === value ? '#bed8ed' : 'transparent' }}><Text style={{ color: '#263f58' }}>{i + 1}</Text></Pressable>;
      })}
    </View>
    <Text style={{ color: '#64788c', textAlign: 'center' }}>{value || 'Select a date'}</Text>
  </View>;
}
