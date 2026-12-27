import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { MapPin } from 'lucide-react-native';
import { styles, blue } from '../styles';
import type { Role, Slot } from '../types';
import { Card, SectionHeader } from './SharedUi';
import { LectureCard } from './LectureCard';
import { localDateKey, mins } from '../constants';

type Props = { todays: Slot[]; slots: Slot[]; checkin: Record<string, string>; now: Date; clockMinutes: number; role: Role; locationBusy: boolean; getCheckin: (slot: Slot) => string | undefined; onMarkAttendance: (slot: Slot) => void; onEditGeofence: (slot: Slot) => void };

export function AttendanceScreen({ todays, slots, checkin, now, clockMinutes, role, locationBusy, getCheckin, onMarkAttendance, onEditGeofence }: Props) {
  const [offset, setOffset] = React.useState(0);
  const month = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const history: { date: string; slot: Slot; attended: boolean }[] = [];
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  for (let day = 1; day <= count; day++) {
    const date = new Date(month.getFullYear(), month.getMonth(), day, 12);
    const key = localDateKey(date);
    if (key > localDateKey(now)) break;
    for (const slot of slots) {
      if (slot.day !== date.getDay() || slot.status === 'Cancelled' || (key === localDateKey(now) && mins(slot.end) > clockMinutes)) continue;
      const legacy = checkin[slot.id];
      history.push({ date: key, slot, attended: Boolean(checkin[slot.id + ':' + key] || (legacy && localDateKey(new Date(legacy)) === key)) });
    }
  }
  const attended = history.filter(item => item.attended).length;
  const courses = [...new Set(history.map(item => item.slot.course))];
  return <>
    <View style={styles.intro}><Text style={styles.eyebrow}>IN-PERSON CHECK-IN</Text><Text style={styles.pageTitle}>Attendance</Text><Text style={styles.muted}>Check in while you are near the lecture room. Location is only requested when you tap Check in.</Text></View>
    <View style={styles.infoBox}><MapPin size={21} color={blue} strokeWidth={2.2} /><View style={{ flex: 1 }}><Text style={styles.infoTitle}>Room proximity required</Text><Text style={styles.muted}>Check-in opens 15 minutes before class and closes 15 minutes after. Your device location is checked once and not tracked in the background.</Text></View></View>
    <SectionHeader title="Today’s lectures" />
    {todays.length ? todays.map(slot => <LectureCard key={slot.id} slot={slot} attendance now={now} clockMinutes={clockMinutes} role={role} locationBusy={locationBusy} getCheckin={getCheckin} onMarkAttendance={onMarkAttendance} onEditGeofence={onEditGeofence} />) : <Card><Text style={styles.muted}>No lectures scheduled today.</Text></Card>}
    <SectionHeader title="Attendance history" />
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable accessibilityLabel="Previous month" onPress={() => setOffset(n => n - 1)} style={{ padding: 12 }}><Text style={styles.cardTitle}>‹</Text></Pressable>
        <Text style={styles.cardTitle}>{month.toLocaleDateString([], { month: 'long', year: 'numeric' })}</Text>
        <Pressable accessibilityLabel="Next month" disabled={offset === 0} onPress={() => setOffset(n => Math.min(0, n + 1))} style={{ padding: 12, opacity: offset === 0 ? 0.35 : 1 }}><Text style={styles.cardTitle}>›</Text></Pressable>
      </View>
      <Text style={styles.cardTitle}>{attended} of {history.length} classes attended</Text>
      <Text style={styles.muted}>{history.length ? Math.round(attended / history.length * 100) : 0}% · {history.length - attended} without check-in</Text>
      <Text style={styles.muted}>Based on the current recurring timetable and saved check-ins. Past cancellations or timetable changes may affect these totals.</Text>
    </Card>
    {courses.map(course => {
      const entries = history.filter(item => item.slot.course === course);
      return <Card key={course}><Text style={styles.cardTitle}>{course}</Text><Text style={styles.muted}>{entries.filter(item => item.attended).length} of {entries.length} attended</Text></Card>;
    })}
    {history.slice().reverse().map(item => <View key={item.slot.id + ':' + item.date} style={{ paddingVertical: 8 }}><Text style={styles.muted}>{item.date} · {item.slot.course} · {item.attended ? 'Checked in' : 'No check-in'}</Text></View>)}
    {role === 'Cohort admin' && <><SectionHeader title="Room setup" /><Text style={styles.muted}>Add the room coordinates to enable check-in. Get the latitude and longitude from a map pin inside each lecture room.</Text></>}
  </>;
}
