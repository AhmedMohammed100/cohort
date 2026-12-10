import React from 'react';
import { Text, View } from 'react-native';
import { MapPin } from 'lucide-react-native';
import { styles, blue } from '../styles';
import type { Role, Slot } from '../types';
import { Card, SectionHeader } from './SharedUi';
import { LectureCard } from './LectureCard';

type Props = { todays: Slot[]; now: Date; clockMinutes: number; role: Role; locationBusy: boolean; getCheckin: (slot: Slot) => string | undefined; onMarkAttendance: (slot: Slot) => void; onEditGeofence: (slot: Slot) => void };

export function AttendanceScreen({ todays, now, clockMinutes, role, locationBusy, getCheckin, onMarkAttendance, onEditGeofence }: Props) {
  return <>
    <View style={styles.intro}><Text style={styles.eyebrow}>IN-PERSON CHECK-IN</Text><Text style={styles.pageTitle}>Attendance</Text><Text style={styles.muted}>Check in while you are near the lecture room. Location is only requested when you tap Check in.</Text></View>
    <View style={styles.infoBox}><MapPin size={21} color={blue} strokeWidth={2.2} /><View style={{ flex: 1 }}><Text style={styles.infoTitle}>Room proximity required</Text><Text style={styles.muted}>Check-in opens 15 minutes before class and closes 15 minutes after. Your device location is checked once and not tracked in the background.</Text></View></View>
    <SectionHeader title="Today’s lectures" />
    {todays.length ? todays.map(slot => <LectureCard key={slot.id} slot={slot} attendance now={now} clockMinutes={clockMinutes} role={role} locationBusy={locationBusy} getCheckin={getCheckin} onMarkAttendance={onMarkAttendance} onEditGeofence={onEditGeofence} />) : <Card><Text style={styles.muted}>No lectures scheduled today.</Text></Card>}
    {role === 'Cohort admin' && <><SectionHeader title="Room setup" /><Text style={styles.muted}>Add the room coordinates to enable check-in. Get the latitude and longitude from a map pin inside each lecture room.</Text></>}
  </>;
}
