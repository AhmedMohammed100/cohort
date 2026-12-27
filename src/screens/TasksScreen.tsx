import React from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Check, ListTodo, Plus, X, Save } from 'lucide-react-native';
import { C, localDateKey } from '../constants';
import { DatePicker } from '../components/DatePicker';
import { styles, blue } from '../styles';
import type { Assignment } from '../types';
import { SectionHeader } from './SharedUi';
import { GlassFinish, raisedGlass } from '../components/GlassSurface';

type Props = { assignments: Assignment[]; now: Date; onToggle: (assignment: Assignment) => void; onSave: (assignment: Assignment) => void; onDelete: (id: string) => void };

export function TasksScreen({ assignments, now, onToggle, onSave, onDelete }: Props) {
  const [draft, setDraft] = React.useState<Assignment | null>(null);
  const [filter, setFilter] = React.useState('All');
  const open = (item?: Assignment) => setDraft(item ? { ...item } : { id: Date.now().toString() + Math.random().toString(36).slice(2), title: '', course: Object.keys(C)[0], due: localDateKey(now), format: 'Assignment', done: false, priority: 'Medium' });
  const save = () => { if (!draft?.title.trim()) return; onSave({ ...draft, title: draft.title.trim() }); setDraft(null); };
  const chip = (label: string, selected: boolean, action: () => void, Icon?: typeof Plus) => <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected }} onPress={action} style={[raisedGlass, { borderRadius: 14, paddingHorizontal: 11, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', gap: 5 }, selected && { backgroundColor: 'rgba(186,215,242,0.95)' }]}><GlassFinish />{Icon && <Icon size={15} color="#263f58" />}<Text style={{ color: '#263f58', fontWeight: '600', fontSize: 13 }}>{label}</Text></Pressable>;
  const overdueAssignments = assignments.filter(item => !item.done && item.due.slice(0, 10) < localDateKey(now));
  const dueSoonAssignments = assignments.filter(item => !item.done && item.due.slice(0, 10) >= localDateKey(now) && item.due.slice(0, 10) <= localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 3)));
  return <>
    <View style={styles.intro}><Text style={styles.eyebrow}>STAY ON TOP OF IT</Text><Text style={styles.pageTitle}>Assignments</Text><Text style={styles.muted}>Your progress is saved on this device.</Text></View>
    <View style={[styles.taskOverview, raisedGlass]}><GlassFinish /><View style={styles.taskOverviewItem}><Text style={[styles.taskOverviewNumber, overdueAssignments.length > 0 && { color: '#B94E42' }]}>{overdueAssignments.length}</Text><Text style={styles.statLabel}>Overdue</Text></View><View style={styles.taskOverviewItem}><Text style={styles.taskOverviewNumber}>{dueSoonAssignments.length}</Text><Text style={styles.statLabel}>Due soon</Text></View><View style={styles.taskOverviewItem}><Text style={styles.taskOverviewNumber}>{assignments.filter(item => item.done).length}</Text><Text style={styles.statLabel}>Completed</Text></View></View>
    <SectionHeader title="Your tasks" trailing={chip('Add task', false, () => open(), Plus)} />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 10 }}>{['All', ...Object.keys(C)].map(c => chip(c, filter === c, () => setFilter(c)))}</ScrollView>
    {assignments.filter(a => filter === 'All' || a.course === filter).length === 0 ? <View style={styles.card}><View style={styles.emptyStateIcon}><ListTodo size={22} color={blue} /></View><Text style={styles.cardTitle}>No assignments yet</Text><Text style={styles.muted}>Add a task to track its deadline.</Text></View> : assignments.filter(a => filter === 'All' || a.course === filter).slice().sort((a, b) => Number(a.done) - Number(b.done) || a.due.localeCompare(b.due)).map(assignment => {
      const overdue = !assignment.done && assignment.due.slice(0, 10) < localDateKey(now);
      return <View key={assignment.id} style={[styles.card, assignment.done && styles.cardDone]}><View style={styles.between}><Pressable style={{ flex: 1 }} onPress={() => open(assignment)}><Text style={styles.courseTag}>{assignment.course} · {assignment.priority || 'Medium'} priority</Text><Text style={styles.cardTitle}>{assignment.title}</Text><Text style={styles.muted}>{overdue ? 'Overdue · ' : ''}{assignment.due} · {assignment.format} · Edit</Text></Pressable><Pressable accessibilityLabel="Toggle completed" onPress={() => onToggle(assignment)} style={[styles.checkbox, assignment.done && styles.checkboxOn]}>{assignment.done && <Check size={15} color="white" />}</Pressable></View></View>;
    })}
    <Modal visible={!!draft} animationType="slide" onRequestClose={() => setDraft(null)}><KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#eef3f8', padding: 18, paddingTop: 45 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
      <Text style={styles.pageTitle}>Assignment</Text>
      {draft && <>
        <TextInput style={styles.formInput} placeholder="Task title" value={draft.title} onChangeText={title => setDraft({ ...draft, title })} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>{Object.keys(C).map(course => chip(course, draft.course === course, () => setDraft({ ...draft, course })))}</View>
        <TextInput style={styles.formInput} placeholder="Type of assignment" value={draft.format} onChangeText={format => setDraft({ ...draft, format })} />
        <View style={{ flexDirection: 'row', gap: 6 }}>{(['Low','Medium','High'] as const).map(priority => chip(priority, draft.priority === priority, () => setDraft({ ...draft, priority })))}</View>
        <DatePicker elevated value={draft.due} onChange={due => setDraft({ ...draft, due })} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9, paddingVertical: 4 }}>
          {chip('Save task', true, save, Save)}
          {chip('Cancel', false, () => setDraft(null), X)}
          {assignments.some(a => a.id === draft.id) && chip('Delete task', false, () => Alert.alert('Delete task?', draft.title, [{ text: 'Cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { onDelete(draft.id); setDraft(null); } }]))}
        </View>
      </>}
    </ScrollView></KeyboardAvoidingView></Modal>
  </>;
}
