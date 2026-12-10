import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Check, ListTodo } from 'lucide-react-native';
import { localDateKey } from '../constants';
import { styles, blue } from '../styles';
import type { Assignment } from '../types';
import { SectionHeader } from './SharedUi';

type Props = { assignments: Assignment[]; now: Date; onToggle: (assignment: Assignment) => void };

export function TasksScreen({ assignments, now, onToggle }: Props) {
  const overdueAssignments = assignments.filter(item => !item.done && item.due.slice(0, 10) < localDateKey(now));
  const dueSoonAssignments = assignments.filter(item => !item.done && item.due.slice(0, 10) >= localDateKey(now) && item.due.slice(0, 10) <= localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 3)));
  return <>
    <View style={styles.intro}><Text style={styles.eyebrow}>STAY ON TOP OF IT</Text><Text style={styles.pageTitle}>Assignments</Text><Text style={styles.muted}>Your progress is saved on this device.</Text></View>
    <View style={styles.taskOverview}><View style={styles.taskOverviewItem}><Text style={[styles.taskOverviewNumber, overdueAssignments.length > 0 && { color: '#B94E42' }]}>{overdueAssignments.length}</Text><Text style={styles.statLabel}>Overdue</Text></View><View style={styles.taskOverviewItem}><Text style={styles.taskOverviewNumber}>{dueSoonAssignments.length}</Text><Text style={styles.statLabel}>Due soon</Text></View><View style={styles.taskOverviewItem}><Text style={styles.taskOverviewNumber}>{assignments.filter(item => item.done).length}</Text><Text style={styles.statLabel}>Completed</Text></View></View>
    <SectionHeader title="Your tasks" trailing={<Text style={styles.muted}>{assignments.filter(item => !item.done).length} remaining</Text>} />
    {assignments.length === 0 ? <View style={styles.card}><View style={styles.emptyStateIcon}><ListTodo size={22} color={blue} /></View><Text style={styles.cardTitle}>No assignments yet</Text><Text style={styles.muted}>New class tasks will appear here with their course and due date.</Text></View> : assignments.slice().sort((a, b) => Number(a.done) - Number(b.done) || a.due.localeCompare(b.due)).map(assignment => {
      const overdue = !assignment.done && assignment.due.slice(0, 10) < localDateKey(now);
      return <Pressable key={assignment.id} onPress={() => onToggle(assignment)} style={[styles.card, assignment.done && styles.cardDone]}><View style={styles.between}><View style={{ flex: 1 }}><Text style={[styles.courseTag, overdue && { color: '#B94E42' }]}>{assignment.course}  ·  {assignment.done ? 'COMPLETED' : overdue ? 'OVERDUE · ' + new Date(assignment.due).toLocaleDateString([], { month: 'short', day: 'numeric' }) : 'DUE ' + new Date(assignment.due).toLocaleDateString([], { month: 'short', day: 'numeric' })}</Text><Text style={[styles.cardTitle, assignment.done && styles.strike]}>{assignment.title}</Text><Text style={styles.muted}>{assignment.format}</Text></View><View style={[styles.checkbox, assignment.done && styles.checkboxOn]}>{assignment.done && <Check size={15} color="white" strokeWidth={3} />}</View></View></Pressable>;
    })}
  </>;
}
