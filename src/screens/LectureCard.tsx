import React from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { CircleCheck } from 'lucide-react-native';
import { mins } from '../constants';
import { styles } from '../styles';
import type { Role, Slot } from '../types';
import { StatusPill } from './SharedUi';
import { GlassFinish } from '../components/GlassSurface';

type Props = {
  slot: Slot;
  attendance?: boolean;
  now: Date;
  clockMinutes: number;
  role: Role;
  locationBusy: boolean;
  getCheckin: (slot: Slot) => string | undefined;
  onMarkAttendance: (slot: Slot) => void;
  onEditGeofence: (slot: Slot) => void;
};

export function LectureCard({ slot, attendance = false, now, clockMinutes, role, locationBusy, getCheckin, onMarkAttendance, onEditGeofence }: Props) {
  const weekday = (slot.day + 6) % 7, currentWeekday = (now.getDay() + 6) % 7;
  const phase = weekday < currentWeekday ? 'completed' : weekday > currentWeekday ? 'upcoming' : mins(slot.start) > clockMinutes ? 'upcoming' : mins(slot.end) <= clockMinutes ? 'completed' : 'in-progress';
  const body = <>
    <GlassFinish />
    <View style={styles.between}><View style={{ flex: 1 }}>
      <Text style={styles.courseTag}>{slot.course}  ·  {slot.start}–{slot.end}</Text><Text style={styles.cardTitle}>{slot.title}</Text><Text style={styles.muted}>{slot.room}  ·  {slot.lecturer}</Text>
    </View><StatusPill label={phase === 'in-progress' ? 'In progress' : phase === 'completed' ? 'Completed' : 'Upcoming'} color={phase === 'in-progress' ? 'amber' : phase === 'completed' ? 'green' : 'blue'} />{slot.status !== 'On time' && <StatusPill label={slot.status} color="amber" />}</View>
    {attendance && <View style={styles.attendanceAction}>{getCheckin(slot) ? <View style={{ flex: 1 }}><View style={styles.inlineIconLabel}><CircleCheck size={17} color="#2D7548" strokeWidth={2.4} /><Text style={styles.successText}>Present</Text></View><Text style={styles.muted}>Checked in {new Date(getCheckin(slot)!).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Text></View> : <><View style={{ flex: 1 }}><Text style={styles.smallLabel}>ROOM CHECK-IN</Text><Text style={styles.muted}>{slot.lat == null ? 'Room GPS needs admin setup' : 'Within ' + slot.radiusM + ' m of ' + slot.room}</Text></View><Pressable disabled={locationBusy || slot.lat == null} onPress={() => onMarkAttendance(slot)} style={[styles.button, (locationBusy || slot.lat == null) && styles.disabled]}><Text style={styles.buttonText}>{locationBusy ? 'Checking…' : 'Check in'}</Text></Pressable></>}</View>}
    {attendance && role === 'Cohort admin' && <Pressable onPress={() => onEditGeofence(slot)}><Text style={styles.link}>{slot.lat == null ? 'Set room location' : 'Edit room location'}</Text></Pressable>}
  </>;
  if (attendance) return <View key={slot.id} style={[styles.card, { overflow: 'hidden' }]}>{body}</View>;
  const details = slot.title + '\n' + slot.room + ' · ' + slot.start + '–' + slot.end + '\n' + slot.lecturer;
  return <Pressable key={slot.id} style={[styles.card, { overflow: 'hidden' }]} accessibilityRole="button" accessibilityLabel={slot.course + ', ' + slot.title + ', ' + slot.start + ' to ' + slot.end} onPress={() => Alert.alert(slot.course + ' · ' + (phase === 'in-progress' ? 'In progress' : phase === 'completed' ? 'Completed' : 'Upcoming'), details)}>{body}</Pressable>;
}
