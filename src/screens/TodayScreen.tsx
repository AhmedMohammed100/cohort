import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CalendarDays, ChevronRight, CircleCheck, ListTodo } from 'lucide-react-native';
import { countdownLabel, dateForWeekday, dayName, localDateKey, mins } from '../constants';
import { styles, blue } from '../styles';
import type { Assignment, MonthlyProgress, Slot } from '../types';
import { Card, SectionHeader } from './SharedUi';
import { LectureCard } from './LectureCard';
import { LinearGradient } from 'expo-linear-gradient';
import { GlassFinish, raisedGlass } from '../components/GlassSurface';
import { TodayIllustration } from '../components/TodayIllustration';

type Props = {
  now: Date; clockMinutes: number; currentSlot?: Slot; nextSlotToday?: Slot; next?: Slot;
  todaySlots: Slot[]; todays: Slot[]; selectedDay: number; onSelectDay: (day: number) => void;
  attendedTodayCount: number; remainingTodayCount: number; monthlyProgress: MonthlyProgress;
  pendingAssignments: Assignment[]; onOpenTasks: () => void; onOpenCalendar: () => void;
  role: 'Student' | 'Course rep' | 'Cohort admin'; locationBusy: boolean;
  getCheckin: (slot: Slot) => string | undefined; onMarkAttendance: (slot: Slot) => void; onEditGeofence: (slot: Slot) => void;
};

export function TodayScreen(props: Props) {
  const { now, clockMinutes, currentSlot, nextSlotToday, next, todaySlots, todays, selectedDay, onSelectDay, attendedTodayCount, remainingTodayCount, monthlyProgress, pendingAssignments, onOpenTasks, onOpenCalendar, role, locationBusy, getCheckin, onMarkAttendance, onEditGeofence } = props;
  return <>
    <View style={[styles.hero, { paddingRight: 100 }]}>
      <LinearGradient pointerEvents="none" colors={todaySlots.length ? ['#244768', '#3d7598', '#31577d'] : ['#35466e', '#52658e', '#354e78']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <TodayIllustration hasClass={todaySlots.length > 0} />
      <Text style={[styles.eyebrow, styles.heroEyebrow]}>{currentSlot ? 'IN PROGRESS' : nextSlotToday ? 'UP NEXT' : todaySlots.length ? 'TODAY COMPLETE' : 'TODAY'}</Text>
      {currentSlot ? <><Text style={styles.heroTitle}>{currentSlot.course} · {currentSlot.title}</Text><View style={styles.heroMetaRow}><Text style={styles.heroMeta}>{currentSlot.room} · ends {currentSlot.end}</Text><Text style={styles.heroLive}>IN PROGRESS</Text></View></> : nextSlotToday ? <><Text style={styles.heroTitle}>{nextSlotToday.course} at {nextSlotToday.start}</Text><Text style={styles.heroMeta}>{nextSlotToday.title} · {nextSlotToday.room}</Text><Text style={styles.heroCountdown}>{countdownLabel(mins(nextSlotToday.start) - clockMinutes)}</Text></> : todaySlots.length ? <><Text style={styles.heroTitle}>You’re done for today!</Text>{next && <Text style={styles.heroMeta}>Next class: {dayName(next.day)} · {next.start} · {next.course}</Text>}</> : <><Text style={styles.heroTitle}>No classes scheduled today</Text>{next ? <Text style={styles.heroMeta}>Next class: {dayName(next.day)} · {next.start} · {next.course}</Text> : <Text style={styles.heroMeta}>Enjoy the free day.</Text>}</>}
    </View>
    <View style={styles.snapshotRow}><View style={[styles.statCard, raisedGlass]}><GlassFinish /><Text style={styles.statValue}>{todaySlots.length}</Text><Text style={styles.statLabel}>Classes today</Text></View><View style={[styles.statCard, raisedGlass]}><GlassFinish /><Text style={styles.statValue}>{attendedTodayCount}</Text><Text style={styles.statLabel}>Attended</Text></View><View style={[styles.statCard, raisedGlass]}><GlassFinish /><Text style={styles.statValue}>{remainingTodayCount}</Text><Text style={styles.statLabel}>Remaining</Text></View></View>
    <View style={[styles.progressCard, raisedGlass]}><GlassFinish /><View style={styles.between}><View><Text style={styles.courseTag}>THIS MONTH</Text><Text style={styles.cardTitle}>Academic progress</Text></View><CircleCheck size={20} color={blue} strokeWidth={2} /></View><Text style={styles.muted}>Attendance this month and completion across saved assignments.</Text><View style={styles.progressStats}><View style={styles.progressStat}><Text style={styles.progressValue}>{monthlyProgress.held ? monthlyProgress.attendancePercent + '%' : '—'}</Text><Text style={styles.statLabel}>Attendance</Text><View style={styles.progressTrack}><View style={[styles.progressFill, { width: monthlyProgress.attendancePercent + '%' }]} /></View><Text style={styles.progressHint}>{monthlyProgress.attended} of {monthlyProgress.held} completed classes</Text></View><View style={styles.progressStat}><Text style={styles.progressValue}>{monthlyProgress.totalTasks ? Math.round(monthlyProgress.completedTasks / monthlyProgress.totalTasks * 100) + '%' : '—'}</Text><Text style={styles.statLabel}>Tasks completed</Text><View style={styles.progressTrack}><View style={[styles.progressFill, { width: (monthlyProgress.totalTasks ? Math.round(monthlyProgress.completedTasks / monthlyProgress.totalTasks * 100) : 0) + '%' }]} /></View><Text style={styles.progressHint}>{monthlyProgress.completedTasks} of {monthlyProgress.totalTasks} tasks</Text></View></View></View>
    <Pressable onPress={onOpenTasks} accessibilityRole="button" style={[styles.taskPeek, raisedGlass]}><GlassFinish /><View style={styles.taskPeekIcon}><ListTodo size={19} color={blue} strokeWidth={2} /></View><View style={{ flex: 1 }}><Text style={styles.taskPeekTitle}>{pendingAssignments.length ? pendingAssignments.length + ' pending task' + (pendingAssignments.length === 1 ? '' : 's') : 'No pending tasks'}</Text><Text style={styles.taskPeekMeta}>{pendingAssignments[0] ? pendingAssignments[0].title + ' · due ' + new Date(pendingAssignments[0].due).toLocaleDateString([], { month: 'short', day: 'numeric' }) : 'Your assignments will appear here.'}</Text></View><ChevronRight size={20} color={blue} /></Pressable>
    <SectionHeader title="Your timetable" trailing={<Pressable onPress={onOpenCalendar} style={[styles.inlineIconLabel, styles.headerActionTarget]}><CalendarDays size={16} color={blue} /><Text style={styles.headerActionText}>Month</Text></Pressable>} />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayRow}>{[1, 2, 3, 4, 5].map(d => { const date = dateForWeekday(d); return <Pressable key={d} onPress={() => onSelectDay(d)} style={[styles.dayButton, selectedDay === d && styles.dayButtonOn]}><Text style={[styles.dayLabel, selectedDay === d && styles.dayLabelOn]}>{dayName(d).slice(0, 3)}</Text><Text style={[styles.dayDate, selectedDay === d && styles.dayLabelOn]}>{date.getDate()}</Text></Pressable>; })}</ScrollView>
    <View style={styles.dayHeadingRow}><Text style={styles.dayHeading}>{dayName(selectedDay)}</Text>{selectedDay === now.getDay() && <Text style={styles.currentTime}>NOW · {now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Text>}</View>
    {todays.length ? todays.map(slot => <LectureCard key={slot.id} slot={slot} now={now} clockMinutes={clockMinutes} role={role} locationBusy={locationBusy} getCheckin={getCheckin} onMarkAttendance={onMarkAttendance} onEditGeofence={onEditGeofence} />) : <Card><Text style={styles.muted}>No classes scheduled for {dayName(selectedDay)}.</Text></Card>}
  </>;
}
