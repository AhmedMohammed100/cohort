import React from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { AcademicEvent } from '../types';

type Props = {
  visible: boolean; onClose: () => void; events: AcademicEvent[];
  onAdd: (title: string, date: string, description: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
};
export function AcademicCalendarEditor({ visible, onClose, events, onAdd, onDelete }: Props) {
  const [title, setTitle] = React.useState('');
  const [date, setDate] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const add = async () => {
    const parsed = new Date(date + 'T12:00:00Z');
    if (!title.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
      Alert.alert('Check event details', 'Enter a title and a valid date in YYYY-MM-DD format.'); return;
    }
    setBusy(true);
    try { await onAdd(title.trim(), date, description.trim()); setTitle(''); setDate(''); setDescription(''); }
    catch (e: any) { Alert.alert('Could not save event', e?.message || 'Try again.'); }
    finally { setBusy(false); }
  };
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}><View style={s.page}>
    <Text style={s.title}>Academic calendar events</Text>
    <Text style={s.text}>Add official dates for your cohort, such as examinations and holidays.</Text>
    <TextInput style={s.input} placeholder="Event title" value={title} onChangeText={setTitle} maxLength={160} />
    <TextInput style={s.input} placeholder="YYYY-MM-DD" value={date} onChangeText={setDate} autoCapitalize="none" maxLength={10} />
    <TextInput style={s.input} placeholder="Details (optional)" value={description} onChangeText={setDescription} maxLength={1000} multiline />
    <Pressable style={s.button} disabled={busy} onPress={() => void add()}><Text style={s.white}>{busy ? 'Saving…' : 'Add event'}</Text></Pressable>
    <ScrollView>{events.map(event => <View key={event.id} style={s.item}><Text style={s.text}>{event.event_date} · {event.title}</Text>
      <Pressable onPress={() => Alert.alert('Remove event?', event.title, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => { void onDelete(event.id).catch((e: any) => Alert.alert('Could not remove event', e?.message)); } }])}><Text style={s.text}>Remove</Text></Pressable>
    </View>)}</ScrollView>
    <Pressable style={s.button} onPress={onClose}><Text style={s.white}>Close</Text></Pressable>
  </View></Modal>;
}
const s = StyleSheet.create({
  page: { flex: 1, padding: 20, paddingTop: 55, gap: 12, backgroundColor: '#F5F6F8' },
  title: { fontSize: 22, fontWeight: '800', color: '#253444' },
  text: { color: '#425568', fontSize: 14 },
  input: { backgroundColor: 'white', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#DCE3EB' },
  button: { backgroundColor: '#465F86', padding: 13, borderRadius: 12, alignItems: 'center' },
  white: { color: 'white', fontWeight: '700' },
  item: { paddingVertical: 12, gap: 6, borderBottomWidth: 1, borderColor: '#DCE3EB' },
});
