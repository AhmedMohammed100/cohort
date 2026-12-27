import React from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { AcademicEvent } from '../types';
import { DatePicker } from './DatePicker';

type Props = {
  visible: boolean; onClose: () => void; events: AcademicEvent[]; initialDate?: string;
  onAdd: (title: string, date: string, description: string) => Promise<void>;
  onUpdate: (id: string, title: string, date: string, description: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
};
export function AcademicCalendarEditor({ visible, onClose, events, onAdd, onUpdate, onDelete, initialDate }: Props) {
  const [title, setTitle] = React.useState('');
  const [date, setDate] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [editing, setEditing] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const reset = () => { setTitle(''); setDate(initialDate || ''); setDescription(''); setEditing(null); };
  React.useEffect(() => { if (visible) { setTitle(''); setDate(initialDate || ''); setDescription(''); setEditing(null); } }, [visible, initialDate]);
  const save = async () => {
    const parsed = new Date(date + 'T12:00:00Z');
    if (!title.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
      Alert.alert('Check event details', 'Enter a title and select a valid date.'); return;
    }
    setBusy(true);
    try {
      if (editing) await onUpdate(editing, title.trim(), date, description.trim());
      else await onAdd(title.trim(), date, description.trim());
      reset();
    } catch (e: any) { Alert.alert('Could not save event', e?.message || 'Try again.'); }
    finally { setBusy(false); }
  };
  const edit = (event: AcademicEvent) => { setEditing(event.id); setTitle(event.title); setDate(event.event_date); setDescription(event.description || ''); };
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}><KeyboardAvoidingView style={s.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={s.header}><Text style={s.title}>Academic calendar events</Text><Pressable onPress={onClose} style={s.close}><Text style={s.text}>Close</Text></Pressable></View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
      <Text style={s.text}>Add official dates for your cohort, such as examinations and holidays.</Text>
      <TextInput style={s.input} placeholder="Event title" value={title} onChangeText={setTitle} maxLength={160} />
      <DatePicker key={editing || 'new'} value={date} onChange={setDate} />
      <TextInput style={s.input} placeholder="Details (optional)" value={description} onChangeText={setDescription} maxLength={1000} multiline />
      <Pressable style={s.button} disabled={busy} onPress={() => void save()}><Text style={s.white}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Add event'}</Text></Pressable>
      {editing && <Pressable style={s.close} onPress={reset}><Text style={s.text}>Cancel edit</Text></Pressable>}
      <Text style={s.title}>Existing events</Text>
      {events.map(event => <View key={event.id} style={s.item}><Text style={s.text}>{event.event_date} · {event.title}</Text>
        <View style={s.header}><Pressable onPress={() => edit(event)}><Text style={s.text}>Edit</Text></Pressable>
        <Pressable onPress={() => Alert.alert('Remove event?', event.title, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => { void onDelete(event.id).then(() => { if (editing === event.id) reset(); }).catch((e: any) => Alert.alert('Could not remove event', e?.message)); } }])}><Text style={s.text}>Remove</Text></Pressable></View>
      </View>)}
    </ScrollView>
  </KeyboardAvoidingView></Modal>;
}
const s = StyleSheet.create({
  page: { flex: 1, padding: 20, paddingTop: 55, gap: 12, backgroundColor: '#F5F6F8' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  close: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 14, backgroundColor: '#e1eaf3' },
  title: { fontSize: 22, fontWeight: '800', color: '#253444', flexShrink: 1 },
  text: { color: '#425568', fontSize: 14 },
  input: { backgroundColor: 'white', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#DCE3EB' },
  button: { backgroundColor: '#465F86', padding: 13, borderRadius: 12, alignItems: 'center' },
  white: { color: 'white', fontWeight: '700' },
  item: { paddingVertical: 12, gap: 6, borderBottomWidth: 1, borderColor: '#DCE3EB' },
});
