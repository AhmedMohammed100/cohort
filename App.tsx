import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Image, Keyboard, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { AppState } from 'react-native';
import * as Network from 'expo-network';
import { BlurTargetView, BlurView } from 'expo-blur';
import { GlassFinish, raisedGlass } from './src/components/GlassSurface';
import { ScreenTransition } from './src/components/Motion';
import { HardwareBackground } from './src/components/HardwareBackground';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase, isSupabaseConfigured } from './src/lib/supabase';
import { openLocalDb, readSnapshot, writeSnapshot } from './src/lib/localDb';
import { syncSnapshots } from './src/lib/sync';
import * as Location from 'expo-location';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Bell, CalendarDays, Check, ChevronLeft, ChevronRight, ListTodo, MapPin, MessageCircle, NotebookTabs, Sparkles, Upload, X, type LucideIcon } from 'lucide-react-native';
import { StudyAssistant } from './src/components/StudyAssistant';
import { DocumentReader, type ReaderFile } from './src/components/DocumentReader';
import { DocumentComposer } from './src/components/DocumentComposer';
import { AcademicCalendarEditor } from './src/components/AcademicCalendarEditor';
import { RevisionDeck } from './src/components/RevisionDeck';
import { PracticeQuiz } from './src/components/PracticeQuiz';
import { storeAssistantFile, type AssistantFile } from './src/lib/assistantFiles';
import { styles, ink, muted, blue, paper, line } from './src/styles';
import type { Tab, Slot, Assignment, Note, Message, Reaction, MessageAttachment, Member, CalendarEvent, AcademicEvent, AppNotification, RevisionCard, StudySession } from './src/types';
import { C, dayName, mins, localDateKey, distanceMeters } from './src/constants';
import { TodayScreen } from './src/screens/TodayScreen';
import { AttendanceScreen } from './src/screens/AttendanceScreen';
import { TasksScreen } from './src/screens/TasksScreen';
import { NotesScreen } from './src/screens/NotesScreen';
import { HubComposer, HubScreen } from './src/screens/HubScreen';

const initialSlots: Slot[] = [
  { id: 'dit103', day: 2, start: '11:00', end: '13:00', course: 'DIT 103', title: 'Communication Skills', room: 'CIBT', lecturer: 'DIT Morning Class', status: 'On time', radiusM: 100 },
  { id: 'dit111', day: 2, start: '13:00', end: '15:00', course: 'DIT 111', title: 'Principles of Economics', room: 'Great Hall', lecturer: 'DIT Morning Class', status: 'On time', radiusM: 100 },
  { id: 'ict-fundamentals', day: 3, start: '09:00', end: '13:00', course: 'Fundamentals of ICT', title: 'Fundamentals of ICT', room: 'Fashion Lab (In Batches)', lecturer: 'DIT Morning Class', status: 'On time', radiusM: 100 },
  { id: 'programming', day: 3, start: '13:00', end: '17:00', course: 'Principles of Programming', title: 'Principles of Programming', room: 'Fashion Lab (In Batches)', lecturer: 'DIT Morning Class', status: 'On time', radiusM: 100 },
  { id: 'dit107', day: 5, start: '11:00', end: '13:00', course: 'DIT 107', title: 'ICT System Support', room: 'CIBT', lecturer: 'DIT Morning Class', status: 'On time', radiusM: 100 },
  { id: 'dit101', day: 5, start: '13:00', end: '15:00', course: 'DIT 101', title: 'Introduction to Pure Mathematics', room: 'CIBT', lecturer: 'DIT Morning Class', status: 'On time', radiusM: 100 },
];
const mergeTimetableSlots = (savedSlots: unknown): Slot[] => {
  const saved = Array.isArray(savedSlots) ? savedSlots as Slot[] : [];
  const savedById = new Map(saved.map(slot => [slot.id, slot]));
  const timetableIds = new Set(initialSlots.map(slot => slot.id));
  const refreshed = initialSlots.map(slot => {
    const previous = savedById.get(slot.id);
    const previousGeofence = previous?.room === slot.room
      ? { lat: previous.lat, lon: previous.lon }
      : { lat: undefined, lon: undefined };
    return previous
      ? { ...previous, ...slot, status: previous.status, radiusM: previous.radiusM, ...previousGeofence }
      : slot;
  });
  return [...refreshed, ...saved.filter(slot => !timetableIds.has(slot.id))];
};
const initialAssignments: Assignment[] = [];
const tabs: { key: Tab; label: string; icon: LucideIcon }[] = [{ key: 'schedule', label: 'Today', icon: CalendarDays }, { key: 'attendance', label: 'Attend', icon: MapPin }, { key: 'tasks', label: 'Tasks', icon: ListTodo }, { key: 'notes', label: 'Notes', icon: NotebookTabs }, { key: 'hub', label: 'Hub', icon: MessageCircle }];

export default function App() {
  const blurTargetRef = useRef<React.ElementRef<typeof View> | null>(null);
  const { width: viewportWidth } = useWindowDimensions();
  const [tab, setTab] = useState<Tab>('schedule');
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [navWidth, setNavWidth] = useState(0);
  const navTranslateX = useRef(new Animated.Value(0)).current;
  const navIndex = tabs.findIndex(item => item.key === tab);
  const navCellWidth = navWidth > 0 ? (navWidth - 17) / tabs.length : 0;
  const channelSidebarWidth = Math.min(232, Math.max(148, viewportWidth * 0.44));
  const channelRailWidth = useRef(new Animated.Value(channelSidebarWidth)).current;
  const [user, setUser] = useState('');
  const [sessionUserId, setSessionUserId] = useState('');
  const [authReady, setAuthReady] = useState(false);
  const [memberVerified, setMemberVerified] = useState(false);
  const [cohortId, setCohortId] = useState('');
  const [cacheReady, setCacheReady] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [signUpMode, setSignUpMode] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [syncStatus, setSyncStatus] = useState('Saved on this device');
  const [role, setRole] = useState<'Student' | 'Course rep' | 'Cohort admin'>('Student');
  const [nameInput, setNameInput] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [slots, setSlots] = useState(initialSlots);
  const [assignments, setAssignments] = useState(initialAssignments);
  const [revisionCards, setRevisionCards] = useState<RevisionCard[]>([]);
  const [revisionCourse, setRevisionCourse] = useState<string | null>(null);
  const [quizCourse, setQuizCourse] = useState<string | null>(null);
  const [studySessions, setStudySessions] = useState<StudySession[]>([]);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageAttachments, setMessageAttachments] = useState<MessageAttachment[]>([]);
  const [pendingAttachments, setPendingAttachments] = useState<DocumentPicker.DocumentPickerAsset[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [editMessageText, setEditMessageText] = useState('');
  const [messageActionBusy, setMessageActionBusy] = useState(false);
  const [hasOlderMessages, setHasOlderMessages] = useState(false);
  const [olderBusy, setOlderBusy] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [membersOpen, setMembersOpen] = useState(false);
  const [channelsExpanded, setChannelsExpanded] = useState(true);
  const [channelSearchOpen, setChannelSearchOpen] = useState(false);
  const [collapsedChannelGroups, setCollapsedChannelGroups] = useState<string[]>([]);
  const [channelQuery, setChannelQuery] = useState('');
  const [activeCourse, setActiveCourse] = useState<string | null>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [readerFile, setReaderFile] = useState<ReaderFile | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [assistantCourse, setAssistantCourse] = useState<string | null>(null);
  const [resourceQuery, setResourceQuery] = useState('');
  const [verifiedResourcesOnly, setVerifiedResourcesOnly] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [academicEvents, setAcademicEvents] = useState<AcademicEvent[]>([]);
  const [academicEditor, setAcademicEditor] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [calendarDay, setCalendarDay] = useState(() => localDateKey(new Date()));
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);
  const [notesBusy, setNotesBusy] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [channel, setChannel] = useState('announcements');
  const [draft, setDraft] = useState('');
  const [selectedDay, setSelectedDay] = useState(new Date().getDay());
  const [now, setNow] = useState(() => new Date());
  const [locationBusy, setLocationBusy] = useState(false);
  const [checkin, setCheckin] = useState<Record<string, string>>({});
  const [editingSlot, setEditingSlot] = useState<Slot | null>(null);
  const [roomLat, setRoomLat] = useState('');
  const [roomLon, setRoomLon] = useState('');
  const [roomRadius, setRoomRadius] = useState('100');

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const lastDateKey = useRef(localDateKey(new Date()));
  useEffect(() => {
    const refreshDate = () => {
      const current = new Date();
      const key = localDateKey(current);
      if (lastDateKey.current !== key) { lastDateKey.current = key; setSelectedDay(current.getDay()); }
      setNow(current);
    };
    const timer = setInterval(refreshDate, 30_000);
    const listener = AppState.addEventListener('change', state => { if (state === 'active') refreshDate(); });
    return () => { clearInterval(timer); listener.remove(); };
  }, []);

  useEffect(() => {
    if (!navCellWidth) return;
    Animated.spring(navTranslateX, { toValue: navIndex * navCellWidth, useNativeDriver: true, stiffness: 190, damping: 19, mass: 0.75 }).start();
  }, [navCellWidth, navIndex, navTranslateX]);

  useEffect(() => {
    Animated.spring(channelRailWidth, { toValue: channelsExpanded ? channelSidebarWidth : 56, useNativeDriver: false, stiffness: 180, damping: 20, mass: 0.8 }).start();
  }, [channelsExpanded, channelSidebarWidth, channelRailWidth]);

  useEffect(() => {
    let active = true;
    openLocalDb().then(async () => {
      if (!supabase) { if (active) setAuthReady(true); return; }
      const { data: { session } } = await supabase.auth.getSession();
      if (active) { setSessionUserId(session?.user.id || ''); setUser(session?.user.user_metadata?.display_name || session?.user.email || ''); if (session?.user.id && supabase) { const membership = await supabase.from('cohort_members').select('cohort_id,role').eq('user_id', session.user.id).limit(1); const cached = membership.error ? await readSnapshot(session.user.id) : null; setMemberVerified(Boolean(membership.data?.length || cached)); if (membership.data?.[0]) { setCohortId(membership.data[0].cohort_id); setRole(membership.data[0].role as typeof role); } } else { setMemberVerified(false); setCohortId(''); } setAuthReady(true); }
    }).catch(() => { if (active) setAuthReady(true); });
    const listener = supabase?.auth.onAuthStateChange((_event, session) => {
      setSessionUserId(session?.user.id || '');
      setUser(session?.user.user_metadata?.display_name || session?.user.email || '');
      if (session?.user.id && supabase) { setMemberVerified(false); setCohortId(''); void supabase.from('cohort_members').select('cohort_id,role').eq('user_id', session.user.id).limit(1).then(async ({ data, error }) => { const cached = error ? await readSnapshot(session.user.id) : null; setMemberVerified(Boolean(data?.length || cached)); if (data?.[0]) { setCohortId(data[0].cohort_id); setRole(data[0].role as typeof role); } }); } else { setMemberVerified(false); setCohortId(''); setRole('Student'); setMessages([]); setNotes([]); }
    });
    return () => { active = false; listener?.data.subscription.unsubscribe(); };
  }, []);

  const applySnapshot = (d: Record<string, any>) => {
    setSlots(mergeTimetableSlots(d.slots)); setAssignments(d.assignments || initialAssignments);
    setRevisionCards(Array.isArray(d.revisionCards) ? d.revisionCards : []);
    setStudySessions(Array.isArray(d.studySessions) ? d.studySessions : []);
    setCheckin(d.checkin || {}); setReadNotificationIds(d.readNotificationIds || []);
  };
  useEffect(() => {
    let active = true;
    setCacheReady(false);
    if (!sessionUserId || !memberVerified) return;
    (async () => {
      await openLocalDb();
      const cached = await readSnapshot(sessionUserId);
      if (cached && active) applySnapshot(cached);
      else if (supabase) {
        await syncSnapshots(sessionUserId);
        const remoteCache = await readSnapshot(sessionUserId);
        if (remoteCache && active) applySnapshot(remoteCache);
      }
      if (active) setCacheReady(true);
    })().catch(() => { if (active) setCacheReady(true); });
    return () => { active = false; };
  }, [sessionUserId, memberVerified]);

  useEffect(() => {
    if (!sessionUserId || !memberVerified || !cacheReady) return;
    const snapshot = { slots, assignments, checkin, readNotificationIds, revisionCards, studySessions };
    void (async () => { await writeSnapshot(sessionUserId, snapshot); const result = await syncSnapshots(sessionUserId); setSyncStatus(result.message); })().catch(() => setSyncStatus('Saved locally; sync will retry'));
  }, [sessionUserId, memberVerified, cacheReady, slots, assignments, checkin, readNotificationIds, revisionCards, studySessions]);

  useEffect(() => {
    if (!sessionUserId || !cacheReady) return;
    let syncing = false;
    const runSync = async () => {
      if (syncing) return; syncing = true;
      const result = await syncSnapshots(sessionUserId).catch(() => ({ ok: false, pending: 1, message: 'Saved locally; sync will retry' }));
      setSyncStatus(result.message); syncing = false;
    };
    const subscription = Network.addNetworkStateListener(state => { if (state.isConnected) void runSync(); });
    const appState = AppState.addEventListener('change', state => { if (state === 'active') void runSync(); });
    return () => { subscription.remove(); appState.remove(); };
  }, [sessionUserId, memberVerified, cacheReady]);

  useEffect(() => {
    if (!sessionUserId || !memberVerified || !cohortId || !supabase) return;
    let live = supabase.channel('cohort-access-' + cohortId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cohort_members', filter: 'cohort_id=eq.' + cohortId }, () => { void refreshMembers(); });
    if (tab === 'hub') {
      void refreshMessages();
      void refreshMembers();
      live = live.on('postgres_changes', { event: '*', schema: 'public', table: 'cohort_messages', filter: 'cohort_id=eq.' + cohortId }, () => { void refreshMessages(); });
      live = live.on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'cohort_messages' }, () => { void refreshMessages(); });
      live = live.on('postgres_changes', { event: '*', schema: 'public', table: 'cohort_message_reactions' }, () => { void refreshMessages(); });
      live = live.on('postgres_changes', { event: '*', schema: 'public', table: 'cohort_message_attachments', filter: 'cohort_id=eq.' + cohortId }, () => { void refreshMessages(); });
    } else if (tab === 'notes') {
      void refreshNotes();
    }
    live.subscribe();
    return () => { if (supabase) void supabase.removeChannel(live); };
  }, [sessionUserId, memberVerified, cohortId, tab, channel]);

  useEffect(() => {
    let active = true;
    setAcademicEvents([]);
    if (supabase && cohortId && memberVerified) {
      void supabase.from('academic_events').select('id,title,event_date,description').eq('cohort_id', cohortId).order('event_date')
        .then(({ data, error }) => { if (active && !error) setAcademicEvents(data || []); });
    }
    return () => { active = false; };
  }, [cohortId, memberVerified]);

  const addAcademicEvent = async (title: string, date: string, description: string) => {
    if (!supabase || !cohortId || !sessionUserId || role !== 'Cohort admin') throw new Error('Cohort admin access is required.');
    const { data, error } = await supabase.from('academic_events').insert({
      cohort_id: cohortId, title, event_date: date, description, created_by: sessionUserId,
    }).select('id,title,event_date,description').single();
    if (error) throw error;
    setAcademicEvents(current => [...current, data].sort((a, b) => a.event_date.localeCompare(b.event_date)));
  };
  const deleteAcademicEvent = async (id: string) => {
    if (!supabase || role !== 'Cohort admin') throw new Error('Cohort admin access is required.');
    const { error } = await supabase.from('academic_events').delete().eq('id', id).eq('cohort_id', cohortId);
    if (error) throw error;
    setAcademicEvents(current => current.filter(event => event.id !== id));
  };
  const updateAcademicEvent = async (id: string, title: string, date: string, description: string) => {
    if (!supabase || !cohortId || role !== 'Cohort admin') throw new Error('Cohort admin access is required.');
    const { data, error } = await supabase.from('academic_events').update({ title, event_date: date, description })
      .eq('id', id).eq('cohort_id', cohortId).select('id,title,event_date,description').single();
    if (error) throw error;
    setAcademicEvents(current => current.map(event => event.id === id ? data : event).sort((a, b) => a.event_date.localeCompare(b.event_date)));
  };

  const clockMinutes = now.getHours() * 60 + now.getMinutes();
  const todaySlots = useMemo(() => slots.filter(slot => slot.day === now.getDay() && slot.status !== 'Cancelled').sort((a, b) => mins(a.start) - mins(b.start)), [slots, now]);
  const todays = useMemo(() => slots.filter(slot => slot.day === selectedDay && slot.status !== 'Cancelled').sort((a, b) => mins(a.start) - mins(b.start)), [slots, selectedDay]);
  const currentSlot = todaySlots.find(slot => mins(slot.start) <= clockMinutes && mins(slot.end) > clockMinutes);
  const nextSlotToday = todaySlots.find(slot => mins(slot.start) > clockMinutes);
  const attendedTodayCount = todaySlots.filter(slot => Boolean(checkin[slot.id + ':' + localDateKey(now)] || (checkin[slot.id] && localDateKey(new Date(checkin[slot.id])) === localDateKey(now)))).length;
  const remainingTodayCount = todaySlots.filter(slot => mins(slot.end) > clockMinutes).length;
  const pendingAssignments = assignments.filter(assignment => !assignment.done).sort((a, b) => new Date(a.due).getTime() - new Date(b.due).getTime());
  const next = useMemo(() => {
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const upcoming = slots.filter(slot => slot.status !== 'Cancelled').map(slot => {
      let daysAhead = (slot.day - now.getDay() + 7) % 7;
      if (daysAhead === 0 && mins(slot.start) <= currentMinutes) daysAhead = 7;
      return { slot, offset: daysAhead * 1440 + mins(slot.start) };
    }).sort((a, b) => a.offset - b.offset)[0];
    return upcoming?.slot;
  }, [slots, now]);

  const calendarEvents = useMemo<CalendarEvent[]>(() => {
    const year = calendarMonth.getFullYear(), month = calendarMonth.getMonth();
    const count = new Date(year, month + 1, 0).getDate();
    const events: CalendarEvent[] = [];
    for (let day = 1; day <= count; day++) {
      const date = new Date(year, month, day);
      const key = localDateKey(date);
      for (const slot of slots) if (slot.day === date.getDay() && slot.status !== 'Cancelled') events.push({ id: 'class:' + slot.id + ':' + key, date: key, title: slot.title, detail: slot.course + ' · ' + slot.start + '–' + slot.end + ' · ' + slot.room, kind: 'class' });
    }
    for (const assignment of assignments) {
      const date = assignment.due.slice(0, 10);
      if (date.startsWith(year + '-' + String(month + 1).padStart(2, '0'))) events.push({ id: 'task:' + assignment.id, date, title: assignment.title, detail: assignment.course + ' · due date', kind: 'assignment' });
    }
    for (const event of academicEvents) {
      if (event.event_date.startsWith(year + '-' + String(month + 1).padStart(2, '0'))) {
        events.push({ id: 'academic:' + event.id, date: event.event_date, title: event.title, detail: event.description || 'Academic calendar', kind: 'academic' });
      }
    }
    return events.sort((a, b) => a.date.localeCompare(b.date) || a.detail.localeCompare(b.detail));
  }, [calendarMonth, slots, assignments, academicEvents]);

  const calendarCells = useMemo(() => {
    const year = calendarMonth.getFullYear(), month = calendarMonth.getMonth();
    const firstOffset = (new Date(year, month, 1).getDay() + 6) % 7;
    const dayCount = new Date(year, month + 1, 0).getDate();
    return Array.from({ length: 42 }, (_, index) => {
      const day = index - firstOffset + 1;
      return day > 0 && day <= dayCount ? new Date(year, month, day) : null;
    });
  }, [calendarMonth]);
  const selectedCalendarEvents = calendarEvents.filter(event => event.date === calendarDay);

  const appNotifications = useMemo<AppNotification[]>(() => {
    const items: AppNotification[] = [];
    if (next) {
      let daysAhead = (next.day - now.getDay() + 7) % 7;
      if (daysAhead === 0 && mins(next.start) <= clockMinutes) daysAhead = 7;
      const start = new Date(now);
      start.setDate(start.getDate() + daysAhead);
      const [hour, minute] = next.start.split(':').map(Number);
      start.setHours(hour, minute, 0, 0);
      const hoursAway = (start.getTime() - now.getTime()) / 3_600_000;
      if (hoursAway > 0 && hoursAway <= 24) items.push({ id: 'class:' + next.id + ':' + localDateKey(start), title: 'Class coming up', detail: next.course + ' · ' + next.start + ' · ' + next.room, target: 'schedule', createdAt: start.toISOString() });
    }
    for (const assignment of assignments.filter(item => !item.done)) {
      const dueDate = assignment.due.slice(0, 10);
      const today = localDateKey(now);
      const dayDelta = Math.round((new Date(dueDate + 'T00:00:00').getTime() - new Date(today + 'T00:00:00').getTime()) / 86_400_000);
      if (dayDelta < 0) items.push({ id: 'overdue:' + assignment.id, title: 'Task overdue', detail: assignment.title + ' · ' + assignment.course, target: 'tasks', createdAt: assignment.due });
      else if (dayDelta <= 3) items.push({ id: 'due:' + assignment.id, title: dayDelta === 0 ? 'Due today' : 'Due in ' + dayDelta + ' day' + (dayDelta === 1 ? '' : 's'), detail: assignment.title + ' · ' + assignment.course, target: 'tasks', createdAt: assignment.due });
    }
    for (const event of academicEvents) {
      const daysAway = Math.round((new Date(event.event_date + 'T12:00:00').getTime() - new Date(localDateKey(now) + 'T12:00:00').getTime()) / 86400000);
      if (daysAway >= 0 && daysAway <= 3) items.push({ id: 'academic:' + event.id + ':' + event.event_date, title: daysAway === 0 ? 'Academic event today' : 'Upcoming academic event', detail: event.title + ' · ' + event.event_date, target: 'schedule', createdAt: event.event_date });
    }
    return items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }, [assignments, academicEvents, next, now, clockMinutes]);
  const unreadNotifications = appNotifications.filter(item => !readNotificationIds.includes(item.id));

  const monthlyProgress = useMemo(() => {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    let held = 0, attended = 0;
    for (let day = new Date(start); day <= now; day.setDate(day.getDate() + 1)) {
      const key = localDateKey(day);
      for (const slot of slots) {
        if (slot.day !== day.getDay() || slot.status === 'Cancelled') continue;
        if (localDateKey(day) === localDateKey(now) && mins(slot.end) > clockMinutes) continue;
        held++;
        if (checkin[slot.id + ':' + key] || (checkin[slot.id] && localDateKey(new Date(checkin[slot.id])) === key)) attended++;
      }
    }
    const completedTasks = assignments.filter(item => item.done).length;
    return { held, attended, attendancePercent: held ? Math.round(attended / held * 100) : 0, completedTasks, totalTasks: assignments.length };
  }, [slots, checkin, assignments, now, clockMinutes]);
  const overdueAssignments = assignments.filter(item => !item.done && item.due.slice(0, 10) < localDateKey(now));
  const dueSoonAssignments = assignments.filter(item => !item.done && item.due.slice(0, 10) >= localDateKey(now) && item.due.slice(0, 10) <= localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 3)));

  const getCheckin = (slot: Slot) => checkin[slot.id + ':' + localDateKey(now)] || (checkin[slot.id] && localDateKey(new Date(checkin[slot.id])) === localDateKey(now) ? checkin[slot.id] : undefined);

  const markAttendance = async (slot: Slot) => {
    if (getCheckin(slot)) return;
    if (slot.lat == null || slot.lon == null) { Alert.alert('Room location not set', 'A cohort admin needs to set the latitude and longitude for this lecture room before students can check in.'); return; }
    setLocationBusy(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') { Alert.alert('Location permission needed', 'Allow location while using Cohort Hub to confirm you are near the lecture room.'); return; }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const d = distanceMeters(pos.coords, { latitude: slot.lat, longitude: slot.lon });
      const now = new Date(), current = now.getHours() * 60 + now.getMinutes();
      if (now.getDay() !== slot.day || current < mins(slot.start) - 15 || current > mins(slot.end) + 15) { Alert.alert('Check-in unavailable', 'Attendance opens 15 minutes before the lecture and closes 15 minutes after it ends.'); return; }
      if (pos.coords.accuracy && pos.coords.accuracy > 100) { Alert.alert('Location is too imprecise', 'Move to a spot with a clearer GPS signal and try again.'); return; }
      if (d > slot.radiusM) { Alert.alert('You are outside the room area', `You are about ${Math.round(d)} m away. Move within ${slot.radiusM} m of ${slot.room} to check in.`); return; }
      const markedAt = new Date(); setCheckin(prev => ({ ...prev, [slot.id + ':' + localDateKey(markedAt)]: markedAt.toISOString() }));
      Alert.alert('Attendance marked', `You checked in for ${slot.course} at ${slot.room}.`);
    } catch { Alert.alert('Could not get your location', 'Check that Location Services are enabled and try again.'); }
    finally { setLocationBusy(false); }
  };

  const editGeofence = (slot: Slot) => { setEditingSlot(slot); setRoomLat(slot.lat == null ? '' : String(slot.lat)); setRoomLon(slot.lon == null ? '' : String(slot.lon)); setRoomRadius(String(slot.radiusM)); };

  const refreshMessages = async () => {
    if (!supabase || !cohortId) return;
    setChatBusy(true);
    const { data, error } = await supabase.from('cohort_messages').select('*,cohort_members(display_name,role)').eq('cohort_id', cohortId).eq('channel', channel).order('created_at', { ascending: false }).limit(100);
    if (error) Alert.alert('Could not load chat', error.message);
    else {
      const rows = ((data || []) as Message[]).reverse();
      setMessages(rows);
      setHasOlderMessages(rows.length === 100);
      if (rows.length) {
        const { data: reactionRows, error: reactionError } = await supabase.from('cohort_message_reactions').select('message_id,user_id,emoji').in('message_id', rows.map(row => row.id));
        if (!reactionError) setReactions((reactionRows || []) as Reaction[]);
        const { data: attachmentRows } = await supabase.from('cohort_message_attachments').select('id,message_id,file_name,storage_path,mime_type,file_size').in('message_id', rows.map(row => row.id));
        setMessageAttachments((attachmentRows || []) as MessageAttachment[]);
      } else { setReactions([]); setMessageAttachments([]); }
    }
    setChatBusy(false);
  };

  const loadOlderMessages = async () => {
    if (!supabase || !cohortId || !messages.length || olderBusy || !hasOlderMessages) return;
    setOlderBusy(true);
    const { data, error } = await supabase.from('cohort_messages').select('*,cohort_members(display_name,role)').eq('cohort_id', cohortId).eq('channel', channel).lt('created_at', messages[0].created_at).order('created_at', { ascending: false }).limit(100);
    if (error) Alert.alert('Could not load older messages', error.message);
    else {
      const rows = ((data || []) as Message[]).reverse();
      setMessages(current => [...rows, ...current]);
      setHasOlderMessages(rows.length === 100);
      if (rows.length) {
        const { data: reactionRows } = await supabase.from('cohort_message_reactions').select('message_id,user_id,emoji').in('message_id', rows.map(row => row.id));
        if (reactionRows) setReactions(current => [...current, ...(reactionRows as Reaction[])]);
        const { data: attachmentRows } = await supabase.from('cohort_message_attachments').select('id,message_id,file_name,storage_path,mime_type,file_size').in('message_id', rows.map(row => row.id));
        if (attachmentRows) setMessageAttachments(current => [...current, ...(attachmentRows as MessageAttachment[])]);
      }
    }
    setOlderBusy(false);
  };

  const toggleReaction = async (message: Message, emoji: string) => {
    if (!supabase || !sessionUserId) return;
    const existing = reactions.find(item => item.message_id === message.id && item.user_id === sessionUserId && item.emoji === emoji);
    if (existing) {
      setReactions(current => current.filter(item => item !== existing));
      const { error } = await supabase.from('cohort_message_reactions').delete().eq('message_id', message.id).eq('user_id', sessionUserId).eq('emoji', emoji);
      if (error) { setReactions(current => [...current, existing]); Alert.alert('Reaction not removed', error.message); }
    } else {
      const reaction = { message_id: message.id, user_id: sessionUserId, emoji };
      setReactions(current => [...current, reaction]);
      const { error } = await supabase.from('cohort_message_reactions').insert(reaction);
      if (error) { setReactions(current => current.filter(item => item !== reaction)); Alert.alert('Reaction not added', error.message); }
    }
  };

  const pickMessageAttachments = async () => {
    const picked = await DocumentPicker.getDocumentAsync({ type: '*/*', multiple: true, copyToCacheDirectory: true })
      .catch((error: any) => { Alert.alert('Could not open files', error?.message || 'Try again.'); return null; });
    if (!picked || picked.canceled) return;
    const accepted = picked.assets.filter(asset => !asset.size || asset.size <= 50 * 1024 * 1024);
    if (accepted.length < picked.assets.length) Alert.alert('Some files were too large', 'Each attachment must be 50 MB or smaller.');
    const combined = [...pendingAttachments, ...accepted];
    if (combined.length > 5) Alert.alert('Attachment limit', 'You can send up to five files with one message.');
    setPendingAttachments(combined.slice(0, 5));
  };

  const openMessageAttachment = async (attachment: MessageAttachment) => {
    if (attachment.mime_type.startsWith('audio/') || attachment.mime_type.startsWith('video/')) {
      if (!supabase) return;
      const { data, error } = await supabase.storage.from('hub-attachments').createSignedUrl(attachment.storage_path, 3600);
      if (error || !data?.signedUrl) { Alert.alert('Could not open media', error?.message || 'Try again.'); return; }
      await Linking.openURL(data.signedUrl);
      return;
    }
    setReaderFile({ name: attachment.file_name, mime: attachment.mime_type, path: attachment.storage_path, bucket: 'hub-attachments', cohortId });
  };

  const refreshNotes = async () => {
    if (!supabase || !cohortId) return;
    setNotesBusy(true);
    const { data, error } = await supabase.from('course_notes').select('*').eq('cohort_id', cohortId).order('created_at', { ascending: false });
    if (error) Alert.alert('Could not load notes', error.message);
    else setNotes((data || []) as Note[]);
    setNotesBusy(false);
  };

  const refreshMembers = async () => {
    if (!supabase || !cohortId) return;
    const { data, error } = await supabase.from('cohort_members').select('user_id,display_name,role').eq('cohort_id', cohortId).order('display_name');
    if (error) Alert.alert('Could not load class members', error.message);
    else { const roster = (data || []) as Member[]; setMembers(roster); const current = roster.find(member => member.user_id === sessionUserId); if (current) setRole(current.role); }
  };

  const sendMessage = async () => {
    const body = draft.trim();
    if ((!body && !pendingAttachments.length) || !supabase || !cohortId || !sessionUserId) return;
    setChatBusy(true);
    const uploadedPaths: string[] = [];
    let createdMessageId: string | null = null;
    try {
      const uploadedFiles = [] as { file_name: string; storage_path: string; mime_type: string; file_size: number }[];
      for (const asset of pendingAttachments) {
        const bytes = await new File(asset.uri).bytes();
        const ext = asset.name.includes('.') ? asset.name.split('.').pop()!.toLowerCase().replace(/[^a-z0-9]/g, '') : 'bin';
        const storagePath = cohortId + '/' + sessionUserId + '/' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.' + ext;
        const mimeType = asset.mimeType || 'application/octet-stream';
        const upload = await supabase.storage.from('hub-attachments').upload(storagePath, bytes, { contentType: mimeType, upsert: false });
        if (upload.error) throw upload.error;
        uploadedPaths.push(storagePath);
        uploadedFiles.push({ file_name: asset.name, storage_path: storagePath, mime_type: mimeType, file_size: asset.size || bytes.byteLength });
      }
      const { data: message, error } = await supabase.from('cohort_messages').insert({
        cohort_id: cohortId, user_id: sessionUserId, channel, body: body || 'Shared an attachment', reply_to_id: replyTo?.id || null,
      }).select('id').single();
      if (error) throw error;
      createdMessageId = message.id;
      if (uploadedFiles.length) {
        const { error: attachmentError } = await supabase.from('cohort_message_attachments').insert(uploadedFiles.map(file => ({ ...file, message_id: message.id, cohort_id: cohortId, user_id: sessionUserId })));
        if (attachmentError) throw attachmentError;
      }
      setDraft(''); setReplyTo(null); setPendingAttachments([]); await refreshMessages();
    } catch (error: any) {
      if (createdMessageId) await supabase.from('cohort_messages').delete().eq('id', createdMessageId).eq('user_id', sessionUserId);
      if (uploadedPaths.length) await supabase.storage.from('hub-attachments').remove(uploadedPaths);
      Alert.alert('Message not sent', error?.message || 'Check your connection and try again.');
    }
    setChatBusy(false);
  };

  const editMessage = (message: Message) => {
    setEditMessageText(message.body); setEditingMessage(message);
  };
  const saveMessageEdit = async () => {
    if (!supabase || !editingMessage || editingMessage.user_id !== sessionUserId || !editMessageText.trim()) return;
    setMessageActionBusy(true);
    try {
      const { data, error } = await supabase.from('cohort_messages').update({ body: editMessageText.trim() })
        .eq('id', editingMessage.id).eq('user_id', sessionUserId).select('id,body,edited_at').single();
      if (error) throw error;
      setMessages(current => current.map(m => m.id === data.id ? { ...m, body: data.body, edited_at: data.edited_at } : m));
      setEditingMessage(null);
    } catch (e: any) { Alert.alert('Could not edit message', e?.message || 'Try again.'); }
    finally { setMessageActionBusy(false); }
  };
  const deleteMessage = (message: Message) => {
    if (!supabase || message.user_id !== sessionUserId) return;
    Alert.alert('Delete message?', 'This removes the message for everyone in the channel.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { void (async () => {
        if (!supabase) return;
        try {
          const { data: files, error: fileError } = await supabase.from('cohort_message_attachments').select('storage_path').eq('message_id', message.id);
          if (fileError) throw fileError;
          const { data, error } = await supabase.from('cohort_messages').delete().eq('id', message.id).eq('user_id', sessionUserId).select('id').single();
          if (error || !data) throw error || new Error('Message could not be deleted.');
          setMessages(current => current.filter(m => m.id !== message.id));
          if (replyTo?.id === message.id) setReplyTo(null);
          if (files?.length) {
            const cleanup = await supabase.storage.from('hub-attachments').remove(files.map(f => f.storage_path));
            if (cleanup.error) Alert.alert('Message deleted', 'The attachment file could not be removed from storage.');
          }
        } catch (e: any) { Alert.alert('Could not delete message', e?.message || 'Try again.'); }
      })(); } },
    ]);
  };
  const deleteNote = (note: Note) => {
    if (!supabase || (note.uploaded_by !== sessionUserId && role !== 'Cohort admin')) return;
    Alert.alert('Delete note?', 'This removes the note from the shared course folder.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { void (async () => {
        if (!supabase) return;
        try {
          const { data, error } = await supabase.from('course_notes').delete().eq('id', note.id).select('id').single();
          if (error || !data) throw error || new Error('Note could not be deleted.');
          setNotes(current => current.filter(n => n.id !== note.id));
          const cleanup = await supabase.storage.from('course-notes').remove([note.storage_path]);
          if (cleanup.error) Alert.alert('Note deleted', 'The file could not be removed from storage.');
        } catch (e: any) { Alert.alert('Could not delete note', e?.message || 'Try again.'); }
      })(); } },
    ]);
  };

  const verifyNote = async (note: Note) => {
    if (!supabase) return;
    const { error } = await supabase.from('course_notes').update({ verified: !note.verified }).eq('id', note.id);
    if (error) Alert.alert('Could not update review', error.message);
    else setNotes(current => current.map(item => item.id === note.id ? { ...item, verified: !note.verified } : item));
  };

  const openNote = async (note: Note) => {
    setReaderFile({ name: note.file_name, mime: note.mime_type, path: note.storage_path, bucket: 'course-notes', cohortId, courseKey: note.course_key });
  };

  const uploadNote = async () => {
    if (!supabase || !cohortId || !sessionUserId || !activeCourse) return;
    const picked = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf','text/plain','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/msword','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/vnd.ms-powerpoint','image/jpeg','image/png'],
      copyToCacheDirectory: true,
    }).catch((error: any) => { Alert.alert('Could not open files', error?.message || 'Try again.'); return null; });
    if (!picked || picked.canceled) return;
    const asset = picked.assets[0];
    if (asset.size && asset.size > 20 * 1024 * 1024) { Alert.alert('File is too large', 'Choose a file smaller than 20 MB.'); return; }
    setUploadBusy(true);
    let storagePath = '';
    try {
      const bytes = await new File(asset.uri).bytes();
      const ext = asset.name.includes('.') ? asset.name.split('.').pop()!.toLowerCase().replace(/[^a-z0-9]/g, '') : 'bin';
      storagePath = cohortId + '/' + sessionUserId + '/' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.' + ext;
      const mimeType = asset.mimeType || 'application/octet-stream';
      const uploaded = await supabase.storage.from('course-notes').upload(storagePath, bytes, { contentType: mimeType, upsert: false });
      if (uploaded.error) throw uploaded.error;
      const title = asset.name.replace(/\.[^.]+$/, '') || asset.name;
      const { data, error } = await supabase.from('course_notes').insert({
        cohort_id: cohortId, course_key: activeCourse, title, file_name: asset.name,
        storage_path: storagePath, mime_type: mimeType, file_size: asset.size || bytes.byteLength,
        uploaded_by: sessionUserId, uploaded_by_name: user,
      }).select('*').single();
      if (error) { await supabase.storage.from('course-notes').remove([storagePath]); throw error; }
      setNotes(current => [data as Note, ...current]);
      Alert.alert('Note uploaded', asset.name + ' was added to ' + activeCourse + '.');
    } catch (error: any) {
      Alert.alert('Upload failed', error?.message || 'Check your connection and try again.');
    } finally { setUploadBusy(false); }
  };

  const saveAssistantNote = async (file: AssistantFile, course: string) => {
    if (!supabase || !cohortId || !sessionUserId || !Object.prototype.hasOwnProperty.call(C, course)) throw new Error('Sign in and choose a course first.');
    const stored = await storeAssistantFile(file, cohortId, sessionUserId, 'course-notes');
    const { data, error } = await supabase.from('course_notes').insert({
      cohort_id: cohortId, course_key: course, title: file.name.replace(/\.[^.]+$/, ''),
      file_name: file.name, storage_path: stored.path, mime_type: file.mimeType, file_size: stored.size,
      uploaded_by: sessionUserId, uploaded_by_name: user,
    }).select('*').single();
    if (error) { await supabase.storage.from('course-notes').remove([stored.path]); throw error; }
    setNotes(current => [data as Note, ...current]);
  };

  const shareAssistantFile = async (file: AssistantFile, target: string, body: string) => {
    if (!supabase || !cohortId || !sessionUserId) throw new Error('Sign in first.');
    if (!['announcements', ...Object.keys(C), 'general-chat', 'exam-prep', 'assignments'].includes(target)) throw new Error('Choose a valid channel.');
    if (target === 'announcements' && role === 'Student') throw new Error('Only reps and admins can post announcements.');
    const stored = await storeAssistantFile(file, cohortId, sessionUserId, 'hub-attachments');
    let messageId: string | null = null;
    try {
      const { data, error } = await supabase.from('cohort_messages').insert({ cohort_id: cohortId, user_id: sessionUserId, channel: target, body }).select('id').single();
      if (error) throw error;
      messageId = data.id;
      const { error: attachmentError } = await supabase.from('cohort_message_attachments').insert({
        message_id: messageId, cohort_id: cohortId, user_id: sessionUserId, file_name: file.name,
        storage_path: stored.path, mime_type: file.mimeType, file_size: stored.size,
      });
      if (attachmentError) throw attachmentError;
    } catch (error) {
      if (messageId) await supabase.from('cohort_messages').delete().eq('id', messageId).eq('user_id', sessionUserId);
      await supabase.storage.from('hub-attachments').remove([stored.path]);
      throw error;
    }
    if (target === channel) await refreshMessages();
  };

  const changeMemberRole = async (member: Member, nextRole: Member['role']) => {
    if (!supabase) return;
    const { error } = await supabase.rpc('set_cohort_member_role', { p_user_id: member.user_id, p_role: nextRole });
    if (error) { Alert.alert('Role not changed', error.message); return; }
    setMembers(current => current.map(item => item.user_id === member.user_id ? { ...item, role: nextRole } : item));
    if (member.user_id === sessionUserId) setRole(nextRole);
  };

  const inviteRoleOptions = (member: Member) => Alert.alert(
    'Change class role', 'Choose a role for ' + (member.display_name || 'this member') + '.',
    [
      { text: 'Student', onPress: () => void changeMemberRole(member, 'Student') },
      { text: 'Course rep', onPress: () => void changeMemberRole(member, 'Course rep') },
      { text: 'Cohort admin', onPress: () => void changeMemberRole(member, 'Cohort admin') },
    ],
  );

  const classPhase = (slot: Slot) => {
    const weekday = (slot.day + 6) % 7, currentWeekday = (now.getDay() + 6) % 7;
    if (weekday < currentWeekday) return 'completed';
    if (weekday > currentWeekday) return 'upcoming';
    if (mins(slot.start) > clockMinutes) return 'upcoming';
    if (mins(slot.end) <= clockMinutes) return 'completed';
    return 'in-progress';
  };

  const submitAuth = async () => {
    if (!supabase) { Alert.alert('Setup needed', 'Add your Supabase project URL and publishable key to .env, apply the SQL migration, then restart Expo.'); return; }
    if (!emailInput.trim() || passwordInput.length < 8) { Alert.alert('Check your details', 'Enter a valid email and a password with at least 8 characters.'); return; }
    if (signUpMode && !codeInput.trim()) { Alert.alert('Class invite code required', 'Ask your class admin for the private invite code before creating your account.'); return; }
    setAuthBusy(true);
    try {
      if (signUpMode) {
        const { data, error } = await supabase.auth.signUp({ email: emailInput.trim(), password: passwordInput, options: { data: { display_name: nameInput.trim() } } });
        if (error) throw error;
        if (!data.session) { Alert.alert('Confirm your email', 'Open the confirmation link sent to your email, then sign in and enter your class invite code.'); return; }
        if (codeInput.trim()) {
          const joined = await supabase.rpc('join_cohort', { p_invite_code: codeInput.trim(), p_display_name: nameInput.trim() });
          if (joined.error) throw joined.error;
        }
        if (!data.user) throw new Error('Account was created, but user details were not returned. Sign in to continue.');
        const membership = await supabase.from('cohort_members').select('cohort_id,role').eq('user_id', data.user.id).limit(1);
        if (membership.data?.[0]) { setRole(membership.data[0].role as typeof role); setCohortId(membership.data[0].cohort_id); }
        setMemberVerified(Boolean(membership.data?.length));
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email: emailInput.trim(), password: passwordInput });
        if (error) throw error;
        if (codeInput.trim()) {
          const joined = await supabase.rpc('join_cohort', { p_invite_code: codeInput.trim(), p_display_name: nameInput.trim() });
          if (joined.error) throw joined.error;
          const membership = await supabase.from('cohort_members').select('cohort_id,role').eq('user_id', data.user.id).limit(1);
          if (membership.error) throw membership.error;
          if (!membership.data.length) throw new Error('Enter the invite code shared by your class admin.');
          setCohortId(membership.data[0].cohort_id);
          setRole(membership.data[0].role as typeof role);
          setMemberVerified(true);
        } else {
          const membership = await supabase.from('cohort_members').select('cohort_id,role').eq('user_id', data.user.id).limit(1);
          if (membership.error) throw membership.error;
          if (!membership.data.length) throw new Error('Enter the invite code shared by your class admin.');
          setCohortId(membership.data[0].cohort_id);
          setRole(membership.data[0].role as typeof role);
          setMemberVerified(true);
        }
      }
    } catch (error: any) { Alert.alert('Sign-in failed', error.message || 'Please try again.'); }
    finally { setAuthBusy(false); }
  };
  const signOut = async () => { if (supabase) await supabase.auth.signOut(); setSessionUserId(''); setUser(''); setMemberVerified(false); setCacheReady(false); };
  if (!authReady) return <SafeAreaView style={styles.safe}><HardwareBackground /><View style={styles.joinWrap}><Text style={styles.joinTitle}>Loading Cohort Hub…</Text></View></SafeAreaView>;
  if (!user || !sessionUserId || !memberVerified) return <SafeAreaView style={styles.safe}><HardwareBackground /><StatusBar barStyle="dark-content" /><ScrollView contentContainerStyle={styles.joinWrap}>
    <View style={styles.brand}><Image source={require('./assets/brand-logo.png')} style={styles.brandMark} resizeMode="cover" /><Text style={styles.brandName}>cohort hub</Text></View>
    <Text style={styles.joinEyebrow}>ACCRA TECHNICAL UNIVERSITY · DIT</Text><Text style={styles.joinTitle}>Your class, in one place.</Text>
    <Text style={styles.joinText}>Timetable, assignments, shared notes and course questions for the Diploma in Information Technology morning class.</Text>
    <View style={styles.joinCard}>
      {!isSupabaseConfigured && <Text style={styles.muted}>Sign-in setup is not complete yet. Add Supabase values to your local .env file and run the SQL setup in README.</Text>}
      {signUpMode && <><Text style={styles.fieldLabel}>Your name</Text><TextInput value={nameInput} onChangeText={setNameInput} placeholder="Full name" style={styles.formInput} /></>}
      <Text style={styles.fieldLabel}>Email</Text><TextInput value={emailInput} onChangeText={setEmailInput} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" style={styles.formInput} />
      <Text style={styles.fieldLabel}>Password</Text><TextInput value={passwordInput} onChangeText={setPasswordInput} placeholder="At least 8 characters" secureTextEntry style={styles.formInput} />
      <Text style={styles.fieldLabel}>Class invite code</Text><TextInput value={codeInput} onChangeText={setCodeInput} placeholder="Ask your class admin" autoCapitalize="characters" style={styles.formInput} />
      <Pressable disabled={authBusy} onPress={submitAuth} style={styles.joinButton}><Text style={styles.joinButtonText}>{authBusy ? 'Please wait…' : signUpMode ? 'Create account' : 'Sign in'}</Text></Pressable>
      <Pressable onPress={() => setSignUpMode(value => !value)}><Text style={styles.muted}>{signUpMode ? 'Already registered? Sign in' : 'New to Cohort Hub? Create an account'}</Text></Pressable>
    </View>
  </ScrollView></SafeAreaView>;

  const renderPhase3Modals = () => <>
    <Modal visible={notificationsOpen} transparent animationType="fade" onRequestClose={() => setNotificationsOpen(false)}><View style={styles.phaseModalShade}><View style={styles.phaseModalCard}><View style={styles.phaseModalHeader}><View><Text style={styles.eyebrow}>ACADEMIC REMINDERS</Text><Text style={styles.sectionTitle}>Notifications</Text></View><Pressable accessibilityLabel="Close notifications" onPress={() => setNotificationsOpen(false)} style={styles.phaseCloseButton}><X size={19} color={ink} /></Pressable></View>{unreadNotifications.length > 0 && <Pressable onPress={() => setReadNotificationIds(current => [...new Set([...current, ...unreadNotifications.map(item => item.id)])].slice(-100))} style={styles.markReadButton}><Text style={styles.link}>Mark all as read</Text></Pressable>}<ScrollView style={styles.notificationList} showsVerticalScrollIndicator={false}>{appNotifications.length === 0 ? <View style={styles.card}><Bell size={22} color={blue} /><Text style={[styles.cardTitle, { marginTop: 10 }]}>You’re all caught up</Text><Text style={styles.muted}>Upcoming classes and assignment deadlines will appear here.</Text></View> : appNotifications.slice().reverse().map(item => { const isUnread = !readNotificationIds.includes(item.id); const Icon = item.target === 'schedule' ? CalendarDays : ListTodo; return <Pressable key={item.id} onPress={() => { setReadNotificationIds(current => current.includes(item.id) ? current : [...current, item.id].slice(-100)); setNotificationsOpen(false); setTab(item.target); }} style={[styles.notificationCard, isUnread && styles.notificationCardUnread]}><View style={styles.notificationIcon}><Icon size={18} color={blue} /></View><View style={{ flex: 1 }}><View style={styles.between}><Text style={styles.notificationTitle}>{item.title}</Text>{isUnread && <View style={styles.unreadDot} />}</View><Text style={styles.muted}>{item.detail}</Text></View></Pressable>; })}</ScrollView><Text style={styles.phaseModalFoot}>Reminders are generated from your timetable and saved tasks on this device.</Text></View></View></Modal>
    <Modal visible={calendarOpen} transparent animationType="slide" onRequestClose={() => setCalendarOpen(false)}><View style={styles.phaseModalShade}><View style={[styles.phaseModalCard, styles.calendarModalCard, raisedGlass]}><GlassFinish /><View style={styles.phaseModalHeader}><View><Text style={styles.eyebrow}>YOUR ACADEMIC SCHEDULE</Text><Text style={styles.sectionTitle}>Calendar</Text></View><Pressable accessibilityLabel="Close calendar" onPress={() => setCalendarOpen(false)} style={styles.phaseCloseButton}><X size={19} color={ink} /></Pressable></View><View style={styles.calendarMonthHeader}><Pressable accessibilityLabel="Previous month" onPress={() => { const month = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1); setCalendarMonth(month); setCalendarDay(localDateKey(month)); }} style={[styles.calendarArrow, raisedGlass]}><GlassFinish /><ChevronLeft size={21} color={blue} /></Pressable><Text style={styles.calendarMonthTitle}>{calendarMonth.toLocaleDateString([], { month: 'long', year: 'numeric' })}</Text><Pressable accessibilityLabel="Next month" onPress={() => { const month = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1); setCalendarMonth(month); setCalendarDay(localDateKey(month)); }} style={[styles.calendarArrow, raisedGlass]}><GlassFinish /><ChevronRight size={21} color={blue} /></Pressable></View><View style={[styles.calendarGrid, raisedGlass]}><GlassFinish />{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((day, index) => <View key={day + index} style={styles.calendarWeekday}><Text style={styles.calendarWeekdayText}>{day}</Text></View>)}{calendarCells.map((date, index) => { if (!date) return <View key={'empty-' + index} style={styles.calendarDateCell} />; const dateKey = localDateKey(date); const events = calendarEvents.filter(event => event.date === dateKey); const selected = dateKey === calendarDay; const today = dateKey === localDateKey(now); return <Pressable key={dateKey} onPress={() => setCalendarDay(dateKey)} style={[styles.calendarDateCell, selected && styles.calendarDateSelected, today && !selected && styles.calendarDateToday]}>{selected && <GlassFinish />}<Text style={[styles.calendarDateText, selected && styles.calendarDateTextSelected]}>{date.getDate()}</Text><View style={styles.calendarDots}>{events.slice(0, 3).map(event => <View key={event.id} style={[styles.calendarDot, { backgroundColor: event.kind === 'class' ? '#31577D' : '#E2A43B' }]} />)}</View></Pressable>; })}</View><View style={styles.calendarLegend}><View style={styles.inlineIconLabel}><View style={[styles.calendarDot, { backgroundColor: blue }]} /><Text style={styles.calendarLegendText}>Classes</Text></View><View style={styles.inlineIconLabel}><View style={[styles.calendarDot, { backgroundColor: '#E2A43B' }]} /><Text style={styles.calendarLegendText}>Due dates</Text></View></View><Text style={styles.calendarAgendaTitle}>{new Date(calendarDay + 'T00:00:00').toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</Text><ScrollView style={styles.calendarAgenda} showsVerticalScrollIndicator={false}>{selectedCalendarEvents.length === 0 ? <Text style={styles.muted}>No classes or assignment deadlines on this date.</Text> : selectedCalendarEvents.map(event => <Pressable key={event.id} onPress={() => { if (event.kind === 'class') setSelectedDay(new Date(event.date + 'T00:00:00').getDay()); if (event.kind !== 'academic') { setCalendarOpen(false); setTab(event.kind === 'class' ? 'schedule' : 'tasks'); } }} style={[styles.calendarEvent, raisedGlass]}><GlassFinish /><View style={[styles.calendarEventMark, { backgroundColor: event.kind === 'class' ? blue : '#E2A43B' }]} /><View style={{ flex: 1 }}><Text style={styles.calendarEventTitle}>{event.title}</Text><Text style={styles.muted}>{event.detail}</Text></View><ChevronRight size={17} color={muted} /></Pressable>)}</ScrollView>{role === 'Cohort admin' && <Pressable onPress={() => { setCalendarOpen(false); setAcademicEditor(true); }} style={[styles.sendButton, raisedGlass, { marginTop: 12, alignItems: 'center' }]}><GlassFinish /><Text style={styles.resourceFilterText}>Add academic event</Text></Pressable>}<Text style={styles.phaseModalFoot}>Calendar shows classes, deadlines and cohort academic events.</Text></View></View></Modal>
  </>;

  const title = tabs.find(t => t.key === tab)?.label || 'Today';
  const screen = tab === 'schedule'
    ? <TodayScreen now={now} clockMinutes={clockMinutes} currentSlot={currentSlot} nextSlotToday={nextSlotToday} next={next} todaySlots={todaySlots} todays={todays} selectedDay={selectedDay} onSelectDay={setSelectedDay} attendedTodayCount={attendedTodayCount} remainingTodayCount={remainingTodayCount} monthlyProgress={monthlyProgress} pendingAssignments={pendingAssignments} onOpenTasks={() => setTab('tasks')} onOpenCalendar={() => { setCalendarMonth(new Date(now.getFullYear(), now.getMonth(), 1)); setCalendarDay(localDateKey(now)); setCalendarOpen(true); }} role={role} locationBusy={locationBusy} getCheckin={getCheckin} onMarkAttendance={markAttendance} onEditGeofence={editGeofence} />
    : tab === 'attendance'
      ? <AttendanceScreen todays={todaySlots} slots={slots} checkin={checkin} now={now} clockMinutes={clockMinutes} role={role} locationBusy={locationBusy} getCheckin={getCheckin} onMarkAttendance={markAttendance} onEditGeofence={editGeofence} />
      : tab === 'tasks'
        ? <TasksScreen assignments={assignments} now={now} onToggle={assignment => setAssignments(items => items.map(item => item.id === assignment.id ? { ...item, done: !item.done } : item))} onSave={assignment => setAssignments(items => items.some(item => item.id === assignment.id) ? items.map(item => item.id === assignment.id ? assignment : item) : [...items, assignment])} onDelete={id => setAssignments(items => items.filter(item => item.id !== id))} />
        : <NotesScreen onQuiz={setQuizCourse} onRevise={setRevisionCourse} revisionCount={revisionCards.filter(card => card.course === activeCourse && card.due <= localDateKey(now)).length} onCompose={() => setComposerOpen(true)} currentUserId={sessionUserId} onDelete={deleteNote} onAssistant={course => { setAssistantCourse(course); setAssistantOpen(true); }} notes={notes} activeCourse={activeCourse} onSetActiveCourse={setActiveCourse} resourceQuery={resourceQuery} onSetResourceQuery={setResourceQuery} verifiedResourcesOnly={verifiedResourcesOnly} onSetVerifiedResourcesOnly={setVerifiedResourcesOnly} cohortId={cohortId} uploadBusy={uploadBusy} notesBusy={notesBusy} role={role} onUpload={() => void uploadNote()} onOpen={note => void openNote(note)} onVerify={note => void verifyNote(note)} />;
  const hubScreen = <HubScreen onEditMessage={editMessage} onDeleteMessage={deleteMessage} channelRailWidth={channelRailWidth} role={role} members={members} membersOpen={membersOpen} onToggleMembers={() => setMembersOpen(open => !open)} onChangeMemberRole={inviteRoleOptions} channelsExpanded={channelsExpanded} onToggleChannels={() => setChannelsExpanded(open => !open)} channelSearchOpen={channelSearchOpen} onToggleChannelSearch={() => setChannelSearchOpen(open => !open)} channelQuery={channelQuery} onChangeChannelQuery={setChannelQuery} collapsedChannelGroups={collapsedChannelGroups} onToggleChannelGroup={name => setCollapsedChannelGroups(current => current.includes(name) ? current.filter(item => item !== name) : [...current, name])} channel={channel} onSelectChannel={value => { setChannel(value); setReplyTo(null); }} messages={messages} messageAttachments={messageAttachments} reactions={reactions} currentUserId={sessionUserId} chatBusy={chatBusy} hasOlderMessages={hasOlderMessages} olderBusy={olderBusy} onRefreshMessages={() => void refreshMessages()} onLoadOlderMessages={() => void loadOlderMessages()} onReply={setReplyTo} onReact={(message, emoji) => void toggleReaction(message, emoji)} onOpenAttachment={attachment => void openMessageAttachment(attachment)} />;
  const hubComposer = <HubComposer blurTargetRef={blurTargetRef} keyboardVisible={keyboardVisible} replyTo={replyTo} onCancelReply={() => setReplyTo(null)} pendingAttachments={pendingAttachments} onRemoveAttachment={index => setPendingAttachments(current => current.filter((_, item) => item !== index))} chatBusy={chatBusy} channel={channel} role={role} onPickAttachments={() => void pickMessageAttachments()} draft={draft} onChangeDraft={setDraft} onSendMessage={() => void sendMessage()} />;
  return <SafeAreaView style={styles.safe}><HardwareBackground /><StatusBar barStyle="dark-content" /><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={0}><View style={styles.topbar}>
    <View style={styles.brand} accessible accessibilityLabel="Cohort Hub"><Image source={require('./assets/brand-logo.png')} style={{ width: 40, height: 40, borderRadius: 12 }} resizeMode="cover" /></View>
    <View style={styles.topbarActions}><Pressable accessibilityRole="button" accessibilityLabel="Open study assistant" onPress={() => { setAssistantCourse(null); setAssistantOpen(true); }} style={styles.notificationButton}><Sparkles size={20} color={ink} /></Pressable><Pressable accessibilityLabel="Open reminders" onPress={() => setNotificationsOpen(true)} style={styles.notificationButton}><Bell size={20} color={ink} strokeWidth={2} />{unreadNotifications.length > 0 && <View style={styles.notificationBadge}><Text style={styles.notificationBadgeText}>{unreadNotifications.length > 9 ? '9+' : unreadNotifications.length}</Text></View>}</Pressable><Pressable accessibilityRole="button" accessibilityLabel="Open your profile" onPress={() => Alert.alert('Your profile', user + '\n' + role + '\n' + syncStatus, [{ text: 'Sign out', style: 'destructive', onPress: signOut }, { text: 'Done' }])} style={styles.avatarShell}><View style={styles.avatar}><Text style={styles.avatarText}>{user.slice(0, 1).toUpperCase()}</Text></View></Pressable></View>
  </View><BlurTargetView ref={blurTargetRef} style={{ flex: 1 }}><ScreenTransition key={tab}>{tab === 'hub' ? hubScreen : <ScrollView key={tab} contentContainerStyle={[styles.content, { paddingBottom: 98 }]} showsVerticalScrollIndicator={false}>{tab !== 'schedule' && <Text style={styles.hiddenTitle}>{title}</Text>}{screen}</ScrollView>}</ScreenTransition></BlurTargetView>{tab === 'hub' && hubComposer}{!keyboardVisible && <View style={styles.glassNavShadow}><BlurView blurTarget={blurTargetRef} blurMethod="dimezisBlurView" intensity={58} tint="light" style={styles.glassNav} onLayout={event => setNavWidth(event.nativeEvent.layout.width)}><LinearGradient pointerEvents="none" colors={['rgba(235,245,255,0.16)', 'rgba(154,188,222,0.08)', 'rgba(240,247,255,0.12)']} start={{ x: 0.15, y: 0 }} end={{ x: 0.85, y: 1 }} style={StyleSheet.absoluteFill} /><View pointerEvents="none" style={styles.glassRefraction} /><Animated.View pointerEvents="none" style={[styles.navActiveCapsule, raisedGlass, { width: navCellWidth, transform: [{ translateX: navTranslateX }] }]}><View style={styles.activeCapsuleClip}><LinearGradient pointerEvents="none" colors={['rgba(255,255,255,0.88)', 'rgba(248,251,255,0.68)', 'rgba(218,228,240,0.48)', 'rgba(180,198,220,0.34)']} locations={[0, 0.22, 0.68, 1]} start={{ x: 0.05, y: 0 }} end={{ x: 0.92, y: 1 }} style={StyleSheet.absoluteFill} /><LinearGradient pointerEvents="none" colors={['rgba(255,255,255,0.28)', 'rgba(255,255,255,0.03)', 'rgba(121,164,208,0.16)']} start={{ x: 0.15, y: 0 }} end={{ x: 0.95, y: 1 }} style={StyleSheet.absoluteFill} /></View></Animated.View>{tabs.map(t => { const Icon = t.icon; const active = tab === t.key; return <Pressable key={t.key} accessibilityRole="tab" accessibilityLabel={t.label} accessibilityState={{ selected: active }} onPress={() => setTab(t.key)} style={styles.navItem}><View style={styles.navIconWrap}><Icon size={active ? 23 : 22} color={active ? '#1C2630' : '#52677A'} strokeWidth={active ? 2.25 : 1.9} /></View><Text style={[styles.navLabel, active && styles.navLabelOn]}>{t.label}</Text></Pressable>; })}</BlurView></View>}{renderPhase3Modals()}<DocumentComposer visible={composerOpen} userId={sessionUserId} course={activeCourse} canAnnounce={role !== "Student"} onClose={() => setComposerOpen(false)} onSave={saveAssistantNote} onShare={shareAssistantFile} /><DocumentReader file={readerFile} userId={sessionUserId} onClose={() => setReaderFile(null)} onSaveCopy={file => readerFile?.courseKey ? saveAssistantNote(file, readerFile.courseKey) : Promise.reject(new Error("No course selected"))} /><Modal visible={!!editingMessage} transparent animationType="slide" onRequestClose={() => setEditingMessage(null)}><View style={styles.modalShade}><View style={styles.modalCard}><Text style={styles.sectionTitle}>Edit message</Text><TextInput multiline maxLength={2000} value={editMessageText} onChangeText={setEditMessageText} style={[styles.formInput, { height: 100 }]} /><View style={styles.modalActions}><Pressable onPress={() => setEditingMessage(null)} style={styles.cancelButton}><Text style={styles.cancelText}>Cancel</Text></Pressable><Pressable disabled={messageActionBusy || !editMessageText.trim()} onPress={() => void saveMessageEdit()} style={styles.joinButton}><Text style={styles.joinButtonText}>{messageActionBusy ? 'Saving…' : 'Save changes'}</Text></Pressable></View></View></View></Modal><PracticeQuiz key={"quiz:" + (quizCourse || "closed")} visible={!!quizCourse} course={quizCourse || ""} cards={revisionCards} sessions={studySessions} onClose={() => setQuizCourse(null)} onComplete={session => setStudySessions(current => [...current, session].slice(-500))} /><RevisionDeck key={"revision:" + (revisionCourse || "closed")} visible={!!revisionCourse} course={revisionCourse} cards={revisionCards} onClose={() => setRevisionCourse(null)} onChange={setRevisionCards} /><AcademicCalendarEditor initialDate={calendarDay} visible={academicEditor} onClose={() => setAcademicEditor(false)} events={academicEvents} onAdd={addAcademicEvent} onUpdate={updateAcademicEvent} onDelete={deleteAcademicEvent} /><StudyAssistant key={sessionUserId} visible={assistantOpen} onClose={() => setAssistantOpen(false)} courseKey={assistantCourse} cohortId={cohortId} role={role} slots={slots} assignments={assignments} academicEvents={academicEvents} onSave={saveAssistantNote} onShare={shareAssistantFile} /><Modal visible={!!editingSlot} transparent animationType="slide" onRequestClose={() => setEditingSlot(null)}><View style={styles.modalShade}><View style={styles.modalCard}><Text style={styles.sectionTitle}>Set room location</Text><Text style={[styles.muted, { marginTop: 5, marginBottom: 14 }]}>{editingSlot?.course} · {editingSlot?.room}. Attendance check-in stays disabled until this lecture room has coordinates.</Text><Text style={styles.fieldLabel}>Latitude</Text><TextInput value={roomLat} onChangeText={setRoomLat} keyboardType="decimal-pad" placeholder="e.g. 40.7128" style={styles.formInput} /><Text style={styles.fieldLabel}>Longitude</Text><TextInput value={roomLon} onChangeText={setRoomLon} keyboardType="decimal-pad" placeholder="e.g. -74.0060" style={styles.formInput} /><Text style={styles.fieldLabel}>Allowed radius (meters)</Text><TextInput value={roomRadius} onChangeText={setRoomRadius} keyboardType="number-pad" placeholder="100" style={styles.formInput} /><View style={styles.modalActions}><Pressable onPress={() => setEditingSlot(null)} style={styles.cancelButton}><Text style={styles.cancelText}>Cancel</Text></Pressable><Pressable onPress={() => { const lat = Number(roomLat), lon = Number(roomLon), r = Number(roomRadius); if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180 || !Number.isFinite(r) || r < 30 || r > 1000) { Alert.alert('Check the values', 'Use valid coordinates and a radius between 30 and 1,000 meters.'); return; } const id = editingSlot!.id; setSlots(xs => xs.map(s => s.id === id ? { ...s, lat, lon, radiusM: r } : s)); setEditingSlot(null); }} style={styles.joinButton}><Text style={styles.joinButtonText}>Save location</Text></Pressable></View></View></View></Modal></KeyboardAvoidingView></SafeAreaView>;
}
