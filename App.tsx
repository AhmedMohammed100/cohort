import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Linking, Modal, Pressable, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native';
import { AppState } from 'react-native';
import * as Network from 'expo-network';
import { BlurTargetView, BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase, isSupabaseConfigured } from './src/lib/supabase';
import { openLocalDb, readSnapshot, writeSnapshot } from './src/lib/localDb';
import { syncSnapshots } from './src/lib/sync';
import * as Location from 'expo-location';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { ArrowRight, ArrowUp, ArrowUpRight, AudioLines, Bell, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, CircleCheck, FileText, FolderOpen, Image as ImageIcon, ListTodo, MapPin, MessageCircle, NotebookTabs, Plus, RefreshCw, Search, Upload, Users, Video, X, type LucideIcon } from 'lucide-react-native';
import { StudyAssistant } from './src/components/StudyAssistant';

type Tab = 'schedule' | 'attendance' | 'tasks' | 'notes' | 'hub';
type Slot = { id: string; day: number; start: string; end: string; course: string; title: string; room: string; lecturer: string; status: 'On time' | 'Venue changed' | 'Cancelled'; lat?: number; lon?: number; radiusM: number };
type Assignment = { id: string; course: string; title: string; due: string; format: string; done: boolean };
type Note = { id: string; course_key: string; title: string; file_name: string; storage_path: string; mime_type: string; file_size: number; uploaded_by: string; uploaded_by_name: string; verified: boolean; created_at: string };
type Message = { id: string; user_id: string; channel: string; body: string; created_at: string; reply_to_id?: string | null; cohort_members?: { display_name: string; role: string } | null };
type Reaction = { message_id: string; user_id: string; emoji: string };
type MessageAttachment = { id: string; message_id: string; file_name: string; storage_path: string; mime_type: string; file_size: number };
type Member = { user_id: string; display_name: string; role: 'Student' | 'Course rep' | 'Cohort admin' };
type CalendarEvent = { id: string; date: string; title: string; detail: string; kind: 'class' | 'assignment' };
type AppNotification = { id: string; title: string; detail: string; target: Tab; createdAt: string };
const C = { DIT111: 'Principles of Economics', DIT103: 'Communication Skills', ICT: 'Fundamentals of ICT', PROGRAMMING: 'Principles of Programming', DIT107: 'ICT System Support', DIT101: 'Introduction to Pure Mathematics' };
const folderPalette: Record<string, { bg: string; accent: string; dark: string }> = { DIT111: { bg: '#FFF3DF', accent: '#E7A43B', dark: '#88571C' }, DIT103: { bg: '#E7F4EF', accent: '#55A88A', dark: '#276B58' }, ICT: { bg: '#E9F0FF', accent: '#6889D8', dark: '#3B5794' }, PROGRAMMING: { bg: '#F1EBFF', accent: '#9575D8', dark: '#60499A' }, DIT107: { bg: '#FFECE8', accent: '#E27B69', dark: '#A44D40' }, DIT101: { bg: '#E8F4F8', accent: '#51A0BD', dark: '#2B6D84' } };
const initialSlots: Slot[] = [
  { id: 'dit111', day: 2, start: '13:00', end: '15:00', course: 'DIT 111', title: 'Principles of Economics', room: 'Great Hall', lecturer: 'DIT Morning Class', status: 'On time', radiusM: 100 },
  { id: 'dit103', day: 3, start: '09:00', end: '11:00', course: 'DIT 103', title: 'Communication Skills', room: 'Great Hall', lecturer: 'DIT Morning Class', status: 'On time', radiusM: 100 },
  { id: 'ict-fundamentals', day: 3, start: '11:00', end: '13:00', course: 'Fundamentals of ICT', title: 'Fundamentals of ICT', room: 'Fashion Lab (In Batches)', lecturer: 'DIT Morning Class', status: 'On time', radiusM: 100 },
  { id: 'programming', day: 3, start: '13:00', end: '17:00', course: 'Principles of Programming', title: 'Principles of Programming', room: 'In Batches', lecturer: 'DIT Morning Class', status: 'On time', radiusM: 100 },
  { id: 'dit107', day: 5, start: '11:00', end: '13:00', course: 'DIT 107', title: 'ICT System Support', room: 'Great Hall', lecturer: 'DIT Morning Class', status: 'On time', radiusM: 100 },
  { id: 'dit101', day: 5, start: '13:00', end: '15:00', course: 'DIT 101', title: 'Introduction to Pure Mathematics', room: 'Great Hall', lecturer: 'DIT Morning Class', status: 'On time', radiusM: 100 },
];
const initialAssignments: Assignment[] = [];
const tabs: { key: Tab; label: string; icon: LucideIcon }[] = [{ key: 'schedule', label: 'Today', icon: CalendarDays }, { key: 'attendance', label: 'Attend', icon: MapPin }, { key: 'tasks', label: 'Tasks', icon: ListTodo }, { key: 'notes', label: 'Notes', icon: NotebookTabs }, { key: 'hub', label: 'Hub', icon: MessageCircle }];
const attachmentIconFor = (mimeType: string): LucideIcon => mimeType.startsWith('image/') ? ImageIcon : mimeType.startsWith('video/') ? Video : mimeType.startsWith('audio/') ? AudioLines : FileText;
const dayName = (n: number) => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][n];
const dateForWeekday = (weekday: number) => { const today = new Date(); const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate()); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) + weekday - 1); return monday; };
const mins = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const localDateKey = (d: Date) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
const countdownLabel = (n: number) => n <= 0 ? 'Starting now' : n < 60 ? 'Starts in ' + n + ' min' : 'Starts in ' + Math.floor(n / 60) + ' hr' + (n % 60 ? ' ' + (n % 60) + ' min' : '');
function distanceMeters(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) { const R = 6371000, rad = (v: number) => v * Math.PI / 180; const dLat = rad(b.latitude - a.latitude), dLon = rad(b.longitude - a.longitude); const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2; return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x)); }

export default function App() {
  const blurTargetRef = useRef<React.ElementRef<typeof View> | null>(null);
  const [tab, setTab] = useState<Tab>('schedule');
  const [navWidth, setNavWidth] = useState(0);
  const navTranslateX = useRef(new Animated.Value(0)).current;
  const navIndex = tabs.findIndex(item => item.key === tab);
  const navCellWidth = navWidth > 0 ? (navWidth - 17) / tabs.length : 0;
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
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageAttachments, setMessageAttachments] = useState<MessageAttachment[]>([]);
  const [pendingAttachments, setPendingAttachments] = useState<DocumentPicker.DocumentPickerAsset[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [hasOlderMessages, setHasOlderMessages] = useState(false);
  const [olderBusy, setOlderBusy] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [membersOpen, setMembersOpen] = useState(false);
  const [activeCourse, setActiveCourse] = useState<string | null>(null);
  const [resourceQuery, setResourceQuery] = useState('');
  const [verifiedResourcesOnly, setVerifiedResourcesOnly] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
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

  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(timer); }, []);

  useEffect(() => {
    if (!navCellWidth) return;
    Animated.spring(navTranslateX, { toValue: navIndex * navCellWidth, useNativeDriver: true, stiffness: 190, damping: 19, mass: 0.75 }).start();
  }, [navCellWidth, navIndex, navTranslateX]);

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
    setSlots(d.slots || initialSlots); setAssignments(d.assignments || initialAssignments);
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
    const snapshot = { slots, assignments, checkin, readNotificationIds };
    void (async () => { await writeSnapshot(sessionUserId, snapshot); const result = await syncSnapshots(sessionUserId); setSyncStatus(result.message); })().catch(() => setSyncStatus('Saved locally; sync will retry'));
  }, [sessionUserId, memberVerified, cacheReady, slots, assignments, checkin, readNotificationIds]);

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
      live = live.on('postgres_changes', { event: '*', schema: 'public', table: 'cohort_message_reactions' }, () => { void refreshMessages(); });
      live = live.on('postgres_changes', { event: '*', schema: 'public', table: 'cohort_message_attachments', filter: 'cohort_id=eq.' + cohortId }, () => { void refreshMessages(); });
    } else if (tab === 'notes') {
      void refreshNotes();
    }
    live.subscribe();
    return () => { if (supabase) void supabase.removeChannel(live); };
  }, [sessionUserId, memberVerified, cohortId, tab, channel]);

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
    return events.sort((a, b) => a.date.localeCompare(b.date) || a.detail.localeCompare(b.detail));
  }, [calendarMonth, slots, assignments]);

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
    return items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }, [assignments, next, now, clockMinutes]);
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

  const card = (children: React.ReactNode, style?: object) => <View style={[styles.card, style]}>{children}</View>;
  const pill = (label: string, color: 'green' | 'amber' | 'red' | 'blue' = 'blue') => <Text style={[styles.pill, color === 'green' ? styles.pillGreen : color === 'amber' ? styles.pillAmber : color === 'red' ? styles.pillRed : styles.pillBlue]}>{label}</Text>;
  const section = (title: string, trailing?: React.ReactNode) => <View style={styles.sectionHead}><Text style={styles.sectionTitle}>{title}</Text>{trailing}</View>;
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
    if (!supabase) return;
    const { data, error } = await supabase.storage.from('hub-attachments').createSignedUrl(attachment.storage_path, 3600);
    if (error || !data?.signedUrl) { Alert.alert('Could not open attachment', error?.message || 'Try again when online.'); return; }
    await Linking.openURL(data.signedUrl);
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

  const verifyNote = async (note: Note) => {
    if (!supabase) return;
    const { error } = await supabase.from('course_notes').update({ verified: !note.verified }).eq('id', note.id);
    if (error) Alert.alert('Could not update review', error.message);
    else setNotes(current => current.map(item => item.id === note.id ? { ...item, verified: !note.verified } : item));
  };

  const openNote = async (note: Note) => {
    if (!supabase) return;
    const { data, error } = await supabase.storage.from('course-notes').createSignedUrl(note.storage_path, 3600);
    if (error || !data?.signedUrl) { Alert.alert('Could not open file', error?.message || 'Try again when online.'); return; }
    await Linking.openURL(data.signedUrl);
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

  const renderSlot = (s: Slot, attendance = false) => {
    const phase = classPhase(s);
    const body = <>
      <View style={styles.between}><View style={{ flex: 1 }}>
        <Text style={styles.courseTag}>{s.course}  ·  {s.start}–{s.end}</Text><Text style={styles.cardTitle}>{s.title}</Text><Text style={styles.muted}>{s.room}  ·  {s.lecturer}</Text>
      </View>{pill(phase === 'in-progress' ? 'In progress' : phase === 'completed' ? 'Completed' : 'Upcoming', phase === 'in-progress' ? 'amber' : phase === 'completed' ? 'green' : 'blue')}{s.status !== 'On time' && pill(s.status, 'amber')}</View>
      {attendance && <View style={styles.attendanceAction}>{getCheckin(s) ? <View style={{ flex: 1 }}><View style={styles.inlineIconLabel}><CircleCheck size={17} color="#2D7548" strokeWidth={2.4} /><Text style={styles.successText}>Present</Text></View><Text style={styles.muted}>Checked in {new Date(getCheckin(s)!).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Text></View> : <><View style={{ flex: 1 }}><Text style={styles.smallLabel}>ROOM CHECK-IN</Text><Text style={styles.muted}>{s.lat == null ? 'Room GPS needs admin setup' : 'Within ' + s.radiusM + ' m of ' + s.room}</Text></View><Pressable disabled={locationBusy || s.lat == null} onPress={() => markAttendance(s)} style={[styles.button, (locationBusy || s.lat == null) && styles.disabled]}><Text style={styles.buttonText}>{locationBusy ? 'Checking…' : 'Check in'}</Text></Pressable></>}</View>}
      {attendance && role === 'Cohort admin' && <Pressable onPress={() => editGeofence(s)}><Text style={styles.link}>{s.lat == null ? 'Set room location' : 'Edit room location'}</Text></Pressable>}
    </>;
    if (attendance) return <View key={s.id} style={styles.card}>{body}</View>;
    const details = s.title + '\\n' + s.room + ' · ' + s.start + '–' + s.end + '\\n' + s.lecturer;
    return <Pressable key={s.id} style={styles.card} accessibilityRole="button" accessibilityLabel={s.course + ', ' + s.title + ', ' + s.start + ' to ' + s.end} onPress={() => Alert.alert(s.course + ' · ' + (phase === 'in-progress' ? 'In progress' : phase === 'completed' ? 'Completed' : 'Upcoming'), details)}>{body}</Pressable>;
  };

  const renderSchedule = () => <>
    <View style={styles.hero}>
      <LinearGradient pointerEvents="none" colors={['#31577D', '#3D6A92']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />

      <Text style={[styles.eyebrow, styles.heroEyebrow]}>{currentSlot ? 'IN PROGRESS' : nextSlotToday ? 'UP NEXT' : todaySlots.length ? 'TODAY COMPLETE' : 'TODAY'}</Text>
       {currentSlot ? <><Text style={styles.heroTitle}>{currentSlot.course} · {currentSlot.title}</Text><View style={styles.heroMetaRow}><Text style={styles.heroMeta}>{currentSlot.room} · ends {currentSlot.end}</Text><Text style={styles.heroLive}>IN PROGRESS</Text></View></> : nextSlotToday ? <><Text style={styles.heroTitle}>{nextSlotToday.course} at {nextSlotToday.start}</Text><Text style={styles.heroMeta}>{nextSlotToday.title} · {nextSlotToday.room}</Text><Text style={styles.heroCountdown}>{countdownLabel(mins(nextSlotToday.start) - clockMinutes)}</Text></> : todaySlots.length ? <><Text style={styles.heroTitle}>You’re done for today!</Text>{next && <Text style={styles.heroMeta}>Next class: {dayName(next.day)} · {next.start} · {next.course}</Text>}</> : <><Text style={styles.heroTitle}>No classes scheduled today</Text>{next ? <Text style={styles.heroMeta}>Next class: {dayName(next.day)} · {next.start} · {next.course}</Text> : <Text style={styles.heroMeta}>Enjoy the free day.</Text>}</>}
    </View>
    <View style={styles.snapshotRow}><View style={styles.statCard}><Text style={styles.statValue}>{todaySlots.length}</Text><Text style={styles.statLabel}>Classes today</Text></View><View style={styles.statCard}><Text style={styles.statValue}>{attendedTodayCount}</Text><Text style={styles.statLabel}>Attended</Text></View><View style={styles.statCard}><Text style={styles.statValue}>{remainingTodayCount}</Text><Text style={styles.statLabel}>Remaining</Text></View></View>
    <View style={styles.progressCard}><View style={styles.between}><View><Text style={styles.courseTag}>THIS MONTH</Text><Text style={styles.cardTitle}>Academic progress</Text></View><CircleCheck size={20} color={blue} strokeWidth={2} /></View><Text style={styles.muted}>Attendance this month and completion across saved assignments.</Text><View style={styles.progressStats}><View style={styles.progressStat}><Text style={styles.progressValue}>{monthlyProgress.held ? monthlyProgress.attendancePercent + '%' : '—'}</Text><Text style={styles.statLabel}>Attendance</Text><View style={styles.progressTrack}><View style={[styles.progressFill, { width: monthlyProgress.attendancePercent + '%' }]} /></View><Text style={styles.progressHint}>{monthlyProgress.attended} of {monthlyProgress.held} completed classes</Text></View><View style={styles.progressStat}><Text style={styles.progressValue}>{monthlyProgress.totalTasks ? Math.round(monthlyProgress.completedTasks / monthlyProgress.totalTasks * 100) + '%' : '—'}</Text><Text style={styles.statLabel}>Tasks completed</Text><View style={styles.progressTrack}><View style={[styles.progressFill, { width: (monthlyProgress.totalTasks ? Math.round(monthlyProgress.completedTasks / monthlyProgress.totalTasks * 100) : 0) + '%' }]} /></View><Text style={styles.progressHint}>{monthlyProgress.completedTasks} of {monthlyProgress.totalTasks} tasks</Text></View></View></View>
    <Pressable onPress={() => setTab('tasks')} accessibilityRole="button" style={styles.taskPeek}><View style={styles.taskPeekIcon}><ListTodo size={19} color={blue} strokeWidth={2} /></View><View style={{ flex: 1 }}><Text style={styles.taskPeekTitle}>{pendingAssignments.length ? pendingAssignments.length + ' pending task' + (pendingAssignments.length === 1 ? '' : 's') : 'No pending tasks'}</Text><Text style={styles.taskPeekMeta}>{pendingAssignments[0] ? pendingAssignments[0].title + ' · due ' + new Date(pendingAssignments[0].due).toLocaleDateString([], { month: 'short', day: 'numeric' }) : 'Your assignments will appear here.'}</Text></View><ChevronRight size={20} color={blue} /></Pressable>
    {section('Your timetable', <Pressable onPress={() => { setCalendarMonth(new Date(now.getFullYear(), now.getMonth(), 1)); setCalendarDay(localDateKey(now)); setCalendarOpen(true); }} style={[styles.inlineIconLabel, styles.headerActionTarget]}><CalendarDays size={16} color={blue} /><Text style={styles.headerActionText}>Month</Text></Pressable>)}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayRow}>{[1, 2, 3, 4, 5].map(d => { const date = dateForWeekday(d); return <Pressable key={d} onPress={() => setSelectedDay(d)} style={[styles.dayButton, selectedDay === d && styles.dayButtonOn]}><Text style={[styles.dayLabel, selectedDay === d && styles.dayLabelOn]}>{dayName(d).slice(0, 3)}</Text><Text style={[styles.dayDate, selectedDay === d && styles.dayLabelOn]}>{date.getDate()}</Text></Pressable>; })}</ScrollView>
    <View style={styles.dayHeadingRow}><Text style={styles.dayHeading}>{dayName(selectedDay)}</Text>{selectedDay === now.getDay() && <Text style={styles.currentTime}>NOW · {now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Text>}</View>{todays.length ? todays.map(s => renderSlot(s)) : card(<Text style={styles.muted}>No classes scheduled for {dayName(selectedDay)}.</Text>)}
  </>;

  const renderAttendance = () => <>
    <View style={styles.intro}><Text style={styles.eyebrow}>IN-PERSON CHECK-IN</Text><Text style={styles.pageTitle}>Attendance</Text><Text style={styles.muted}>Check in while you are near the lecture room. Location is only requested when you tap Check in.</Text></View>
    <View style={styles.infoBox}><MapPin size={21} color={blue} strokeWidth={2.2} /><View style={{ flex: 1 }}><Text style={styles.infoTitle}>Room proximity required</Text><Text style={styles.muted}>Check-in opens 15 minutes before class and closes 15 minutes after. Your device location is checked once and not tracked in the background.</Text></View></View>
    {section('Today’s lectures')}{todays.length ? todays.map(s => renderSlot(s, true)) : card(<Text style={styles.muted}>No lectures scheduled today.</Text>)}
    {role === 'Cohort admin' && <>{section('Room setup')}<Text style={styles.muted}>Add the room coordinates to enable check-in. Get the latitude and longitude from a map pin inside each lecture room.</Text></>}
  </>;

  const renderTasks = () => <>
    <View style={styles.intro}><Text style={styles.eyebrow}>STAY ON TOP OF IT</Text><Text style={styles.pageTitle}>Assignments</Text><Text style={styles.muted}>Your progress is saved on this device.</Text></View>
    <View style={styles.taskOverview}><View style={styles.taskOverviewItem}><Text style={[styles.taskOverviewNumber, overdueAssignments.length > 0 && { color: '#B94E42' }]}>{overdueAssignments.length}</Text><Text style={styles.statLabel}>Overdue</Text></View><View style={styles.taskOverviewItem}><Text style={styles.taskOverviewNumber}>{dueSoonAssignments.length}</Text><Text style={styles.statLabel}>Due soon</Text></View><View style={styles.taskOverviewItem}><Text style={styles.taskOverviewNumber}>{assignments.filter(item => item.done).length}</Text><Text style={styles.statLabel}>Completed</Text></View></View>
    {section('Your tasks', <Text style={styles.muted}>{assignments.filter(item => !item.done).length} remaining</Text>)}
    {assignments.length === 0 ? <View style={styles.card}><View style={styles.emptyStateIcon}><ListTodo size={22} color={blue} /></View><Text style={styles.cardTitle}>No assignments yet</Text><Text style={styles.muted}>New class tasks will appear here with their course and due date.</Text></View> : assignments.slice().sort((a, b) => Number(a.done) - Number(b.done) || a.due.localeCompare(b.due)).map(a => {
      const overdue = !a.done && a.due.slice(0, 10) < localDateKey(now);
      return <Pressable key={a.id} onPress={() => setAssignments(xs => xs.map(x => x.id === a.id ? { ...x, done: !x.done } : x))} style={[styles.card, a.done && styles.cardDone]}><View style={styles.between}><View style={{ flex: 1 }}><Text style={[styles.courseTag, overdue && { color: '#B94E42' }]}>{a.course}  ·  {a.done ? 'COMPLETED' : overdue ? 'OVERDUE · ' + new Date(a.due).toLocaleDateString([], { month: 'short', day: 'numeric' }) : 'DUE ' + new Date(a.due).toLocaleDateString([], { month: 'short', day: 'numeric' })}</Text><Text style={[styles.cardTitle, a.done && styles.strike]}>{a.title}</Text><Text style={styles.muted}>{a.format}</Text></View><View style={[styles.checkbox, a.done && styles.checkboxOn]}>{a.done && <Check size={15} color="white" strokeWidth={3} />}</View></View></Pressable>;
    })}
  </>;

  const renderNotes = () => {
    const query = resourceQuery.trim().toLowerCase();
    const visibleCourses = Object.keys(C).filter(course => !query || course.toLowerCase().includes(query) || C[course as keyof typeof C].toLowerCase().includes(query) || notes.some(note => note.course_key === course && (note.title.toLowerCase().includes(query) || note.file_name.toLowerCase().includes(query))));
    if (!activeCourse) return <>
      <View style={styles.intro}><Text style={styles.eyebrow}>SHARED STUDY MATERIAL</Text><Text style={styles.pageTitle}>Course folders</Text><Text style={styles.muted}>Choose a course to browse or upload its class notes.</Text></View>
      <View style={styles.resourceSearch}><Search size={18} color={muted} /><TextInput value={resourceQuery} onChangeText={setResourceQuery} placeholder="Search courses and files" placeholderTextColor="#8895A3" style={styles.resourceSearchInput} /></View>
      {visibleCourses.length === 0 ? <View style={styles.card}><Text style={styles.muted}>No courses or files match “{resourceQuery}”.</Text></View> : visibleCourses.map(course => {
        const count = notes.filter(note => note.course_key === course).length;
        const tone = folderPalette[course];
        return <Pressable key={course} onPress={() => setActiveCourse(course)} style={[styles.folderTile, { backgroundColor: tone.bg, borderColor: tone.accent + '55' }]}>
          <View style={[styles.folderTab, { backgroundColor: tone.accent }]} />
          <View style={styles.folderTileTop}>
          <LinearGradient colors={[tone.accent, tone.dark] as const} start={{ x: 0.1, y: 0 }} end={{ x: 1, y: 1 }} style={styles.folderGraphic}><FolderOpen size={27} color="white" strokeWidth={1.8} /></LinearGradient>
            <View style={[styles.folderCount, { backgroundColor: 'rgba(255,255,255,0.72)' }]}><Text style={[styles.folderCountText, { color: tone.dark }]}>{count}</Text><Text style={[styles.folderCountLabel, { color: tone.dark }]}>{count === 1 ? 'FILE' : 'FILES'}</Text></View>
          </View>
          <Text style={[styles.courseTag, { color: tone.dark }]}>{course}</Text>
          <Text style={styles.folderTitle}>{C[course as keyof typeof C]}</Text>
          <View style={styles.folderTileFooter}><Text style={[styles.folderOpenText, { color: tone.dark }]}>OPEN FOLDER</Text><ArrowUpRight size={18} color={tone.dark} strokeWidth={2.2} /></View>
        </Pressable>;
      })}
    </>;
    const courseNotes = notes.filter(note => note.course_key === activeCourse && (!query || note.title.toLowerCase().includes(query) || note.file_name.toLowerCase().includes(query)) && (!verifiedResourcesOnly || note.verified));
    return <>
      <View style={styles.intro}><Pressable onPress={() => setActiveCourse(null)}><Text style={styles.link}>‹  All courses</Text></Pressable><Text style={styles.eyebrow}>{activeCourse}</Text><Text style={styles.pageTitle}>{C[activeCourse as keyof typeof C]}</Text><Text style={styles.muted}>Files in this course folder are shared with your cohort.</Text></View>
      <View style={styles.resourceSearch}><Search size={18} color={muted} /><TextInput value={resourceQuery} onChangeText={setResourceQuery} placeholder="Search notes in this folder" placeholderTextColor="#8895A3" style={styles.resourceSearchInput} /></View>
      <StudyAssistant courseKey={activeCourse} courseName={C[activeCourse as keyof typeof C]} cohortId={cohortId} />
      <Pressable accessibilityRole="button" onPress={() => setVerifiedResourcesOnly(value => !value)} style={[styles.resourceFilter, verifiedResourcesOnly && styles.resourceFilterOn]}><CircleCheck size={15} color={verifiedResourcesOnly ? 'white' : blue} /><Text style={[styles.resourceFilterText, verifiedResourcesOnly && { color: 'white' }]}>{verifiedResourcesOnly ? 'Showing reviewed only' : 'Filter reviewed notes'}</Text></Pressable>
      <View style={styles.between}><Text style={styles.sectionTitle}>Course notes</Text><Pressable disabled={uploadBusy} onPress={() => void uploadNote()} style={styles.sendButton}><View style={styles.inlineIconLabel}><Upload size={15} color="white" /><Text style={styles.buttonText}>{uploadBusy ? 'Uploading…' : 'Upload'}</Text></View></Pressable></View>
      <Text style={[styles.muted, { marginBottom: 12 }]}>PDF, Word, PowerPoint, text, JPG or PNG · up to 20 MB</Text>
      {notesBusy ? <Text style={styles.muted}>Loading notes…</Text> : courseNotes.length === 0 ? <View style={styles.card}><Text style={styles.muted}>{query || verifiedResourcesOnly ? 'No notes match these filters.' : 'This folder is empty. Upload the first note for ' + activeCourse + '.'}</Text></View> : courseNotes.map(note => <View key={note.id} style={styles.card}>
        <View style={styles.between}><View style={{ flex: 1 }}><Text style={styles.courseTag}>{note.verified ? 'REVIEWED' : 'CLASS RESOURCE'}</Text><Text style={styles.cardTitle}>{note.title}</Text><Text style={styles.muted}>{note.file_name}</Text><Text style={styles.muted}>By {note.uploaded_by_name || 'Classmate'} · {new Date(note.created_at).toLocaleDateString([], { month: 'short', day: 'numeric' })} · {Math.max(1, Math.round(note.file_size / 1024))} KB</Text></View>{note.verified && pill('Verified', 'green')}</View>
        <View style={styles.noteActions}><Pressable onPress={() => void openNote(note)}><Text style={styles.link}>Open / download</Text></Pressable>{role !== 'Student' && <Pressable onPress={() => void verifyNote(note)}><Text style={styles.link}>{note.verified ? 'Remove review' : 'Mark reviewed'}</Text></Pressable>}</View>
      </View>)}
    </>;
  };

  const renderHub = () => <>
    <View style={styles.intro}><Text style={styles.eyebrow}>COHORT CONVERSATION</Text><Text style={styles.pageTitle}>Class hub</Text><Text style={styles.muted}>{role === 'Student' ? 'Chat with classmates in course channels. Reps post class announcements.' : role === 'Course rep' ? 'Post class announcements, chat in course channels, and review shared notes.' : 'Manage class roles, post announcements, and moderate shared learning resources.'}</Text></View>
    {section('Class members', <Pressable accessibilityRole="button" onPress={() => setMembersOpen(open => !open)} style={styles.manageMembers}><Users size={16} color={blue} strokeWidth={2.2} /><Text style={styles.manageMembersText}>{members.length} {members.length === 1 ? 'member' : 'members'} · {membersOpen ? 'Hide' : 'Manage'}</Text>{membersOpen ? <ChevronUp size={16} color={blue} /> : <ChevronDown size={16} color={blue} />}</Pressable>)}
    {membersOpen && members.map(member => <View key={member.user_id} style={[styles.card, styles.between]}><View style={{ flex: 1 }}><Text style={styles.cardTitle}>{member.display_name || 'Student'}</Text><Text style={styles.muted}>{member.role}</Text></View>{role === 'Cohort admin' && <Pressable onPress={() => inviteRoleOptions(member)}><Text style={styles.link}>Change role</Text></Pressable>}</View>)}
    <View style={styles.channelHeadingRow}><Text style={styles.sectionTitle}>Channels</Text><Pressable onPress={() => void refreshMessages()} style={[styles.inlineIconLabel, styles.headerActionTarget]}><RefreshCw size={15} color={blue} /><Text style={styles.headerActionText}>{chatBusy ? 'Loading…' : 'Refresh'}</Text></Pressable></View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.channelRow}>{['announcements', ...Object.keys(C)].map(c => <Pressable key={c} onPress={() => { setChannel(c); setReplyTo(null); }} style={[styles.channel, channel === c && styles.channelOn]}><Text style={[styles.channelText, channel === c && styles.channelTextOn]}>{c === 'announcements' ? 'Announcements' : c}</Text></Pressable>)}</ScrollView>
    {hasOlderMessages && <Pressable disabled={olderBusy} onPress={() => void loadOlderMessages()} style={styles.olderMessages}><View style={styles.inlineIconLabel}><ArrowUp size={15} color={blue} /><Text style={styles.link}>{olderBusy ? 'Loading older messages…' : 'Load older messages'}</Text></View></Pressable>}
    {messages.length === 0 && !chatBusy ? <View style={styles.card}><Text style={styles.muted}>No messages here yet. Start the conversation.</Text></View> : messages.map(message => {
      const sender = message.cohort_members;
      const parent = message.reply_to_id ? messages.find(item => item.id === message.reply_to_id) : null;
      const ownReactions = reactions.filter(item => item.message_id === message.id);
      const groupedReactions = Array.from(new Set(ownReactions.map(item => item.emoji))).map(emoji => ({ emoji, count: ownReactions.filter(item => item.emoji === emoji).length, mine: ownReactions.some(item => item.emoji === emoji && item.user_id === sessionUserId) }));
      return <View key={message.id} style={[styles.messageCard, message.user_id === sessionUserId && styles.ownMessageCard]}><View style={styles.messageHeader}><View style={styles.messageAvatar}><Text style={styles.messageAvatarText}>{(sender?.display_name || 'C').trim().slice(0, 1).toUpperCase()}</Text></View><View style={{ flex: 1 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}><Text style={styles.messageSender}>{sender?.display_name || 'Classmate'}</Text>{sender && sender.role !== 'Student' && pill(sender.role, 'green')}</View><Text style={styles.messageMeta}>{new Date(message.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</Text></View></View>{parent && <View style={styles.replyQuote}><Text style={styles.replyQuoteTitle}>Replying to {parent.cohort_members?.display_name || 'Classmate'}</Text><Text numberOfLines={2} style={styles.replyQuoteText}>{parent.body}</Text></View>}<Text style={styles.messageText}>{message.body}</Text>{messageAttachments.filter(attachment => attachment.message_id === message.id).map(attachment => <Pressable key={attachment.id} onPress={() => void openMessageAttachment(attachment)} style={styles.attachmentTile}><View style={styles.attachmentIcon}>{React.createElement(attachmentIconFor(attachment.mime_type), { size: 20, color: blue, strokeWidth: 2 })}</View><View style={{ flex: 1 }}><Text numberOfLines={1} style={styles.attachmentName}>{attachment.file_name}</Text><Text style={styles.attachmentMeta}>{Math.max(1, Math.round(attachment.file_size / 1024))} KB · Tap to open</Text></View></Pressable>)}<View style={styles.messageActions}><View style={styles.reactionRow}>{['👍','❤️','😂'].map(emoji => { const item = groupedReactions.find(reaction => reaction.emoji === emoji); return <Pressable key={emoji} onPress={() => void toggleReaction(message, emoji)} style={[styles.reactionChip, item?.mine && styles.reactionChipOn]}><Text style={styles.reactionText}>{emoji}{item ? '  ' + item.count : ''}</Text></Pressable>; })}</View><Pressable onPress={() => { setReplyTo(message); }} style={styles.replyButton}><Text style={styles.replyButtonText}>Reply</Text></Pressable></View></View>;
    })}
    {channel === 'announcements' && role === 'Student' ? <Text style={[styles.muted, { marginBottom: 12 }]}>Only class reps and admins can post announcements. Choose a course channel to message.</Text> : <View>{replyTo && <View style={styles.replyingBar}><View style={{ flex: 1 }}><Text style={styles.replyingTitle}>Replying to {replyTo.cohort_members?.display_name || 'Classmate'}</Text><Text numberOfLines={1} style={styles.replyingBody}>{replyTo.body}</Text></View><Pressable onPress={() => setReplyTo(null)}><Text style={styles.link}>Cancel</Text></Pressable></View>}{pendingAttachments.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pendingAttachmentRow}>{pendingAttachments.map((asset, index) => <View key={asset.uri + index} style={styles.pendingAttachment}><Text numberOfLines={1} style={styles.pendingAttachmentName}>{asset.name}</Text><Pressable onPress={() => setPendingAttachments(current => current.filter((_, i) => i !== index))}><X size={15} color={muted} strokeWidth={2.2} /></Pressable></View>)}</ScrollView>}<View style={styles.composer}><Pressable accessibilityLabel="Add an attachment" disabled={chatBusy} onPress={() => void pickMessageAttachments()} style={styles.composerIconButton}><Plus size={24} color={ink} strokeWidth={1.9} /></Pressable><TextInput value={draft} onChangeText={setDraft} placeholder={replyTo ? 'Write a reply…' : 'Message ' + (channel === 'announcements' ? 'announcements' : channel)} placeholderTextColor="#8895A3" style={styles.input} multiline /><Pressable accessibilityLabel="Send message" disabled={chatBusy || (!draft.trim() && !pendingAttachments.length)} style={[styles.sendIconButton, chatBusy && styles.disabled]} onPress={() => void sendMessage()}><ArrowRight size={23} color="white" strokeWidth={2.4} /></Pressable></View></View>}
  </>;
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
  if (!authReady) return <SafeAreaView style={styles.safe}><View style={styles.joinWrap}><Text style={styles.joinTitle}>Loading Cohort Hub…</Text></View></SafeAreaView>;
  if (!user || !sessionUserId || !memberVerified) return <SafeAreaView style={styles.safe}><StatusBar barStyle="dark-content" /><ScrollView contentContainerStyle={styles.joinWrap}>
    <View style={styles.brand}><View style={styles.brandMark}><Text style={styles.brandMarkText}>C</Text></View><Text style={styles.brandName}>cohort hub</Text></View>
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
    <Modal visible={calendarOpen} transparent animationType="slide" onRequestClose={() => setCalendarOpen(false)}><View style={styles.phaseModalShade}><View style={[styles.phaseModalCard, styles.calendarModalCard]}><View style={styles.phaseModalHeader}><View><Text style={styles.eyebrow}>YOUR ACADEMIC SCHEDULE</Text><Text style={styles.sectionTitle}>Calendar</Text></View><Pressable accessibilityLabel="Close calendar" onPress={() => setCalendarOpen(false)} style={styles.phaseCloseButton}><X size={19} color={ink} /></Pressable></View><View style={styles.calendarMonthHeader}><Pressable accessibilityLabel="Previous month" onPress={() => { const month = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1); setCalendarMonth(month); setCalendarDay(localDateKey(month)); }} style={styles.calendarArrow}><ChevronLeft size={21} color={blue} /></Pressable><Text style={styles.calendarMonthTitle}>{calendarMonth.toLocaleDateString([], { month: 'long', year: 'numeric' })}</Text><Pressable accessibilityLabel="Next month" onPress={() => { const month = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1); setCalendarMonth(month); setCalendarDay(localDateKey(month)); }} style={styles.calendarArrow}><ChevronRight size={21} color={blue} /></Pressable></View><View style={styles.calendarGrid}>{['M','T','W','T','F','S','S'].map((day, index) => <View key={day + index} style={styles.calendarWeekday}><Text style={styles.calendarWeekdayText}>{day}</Text></View>)}{calendarCells.map((date, index) => { if (!date) return <View key={'empty-' + index} style={styles.calendarDateCell} />; const dateKey = localDateKey(date); const events = calendarEvents.filter(event => event.date === dateKey); const selected = dateKey === calendarDay; const today = dateKey === localDateKey(now); return <Pressable key={dateKey} onPress={() => setCalendarDay(dateKey)} style={[styles.calendarDateCell, selected && styles.calendarDateSelected, today && !selected && styles.calendarDateToday]}><Text style={[styles.calendarDateText, selected && styles.calendarDateTextSelected]}>{date.getDate()}</Text><View style={styles.calendarDots}>{events.slice(0, 3).map(event => <View key={event.id} style={[styles.calendarDot, { backgroundColor: event.kind === 'class' ? '#31577D' : '#E2A43B' }]} />)}</View></Pressable>; })}</View><View style={styles.calendarLegend}><View style={styles.inlineIconLabel}><View style={[styles.calendarDot, { backgroundColor: blue }]} /><Text style={styles.calendarLegendText}>Classes</Text></View><View style={styles.inlineIconLabel}><View style={[styles.calendarDot, { backgroundColor: '#E2A43B' }]} /><Text style={styles.calendarLegendText}>Due dates</Text></View></View><Text style={styles.calendarAgendaTitle}>{new Date(calendarDay + 'T00:00:00').toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</Text><ScrollView style={styles.calendarAgenda} showsVerticalScrollIndicator={false}>{selectedCalendarEvents.length === 0 ? <Text style={styles.muted}>No classes or assignment deadlines on this date.</Text> : selectedCalendarEvents.map(event => <Pressable key={event.id} onPress={() => { if (event.kind === 'class') setSelectedDay(new Date(event.date + 'T00:00:00').getDay()); setCalendarOpen(false); setTab(event.kind === 'class' ? 'schedule' : 'tasks'); }} style={styles.calendarEvent}><View style={[styles.calendarEventMark, { backgroundColor: event.kind === 'class' ? blue : '#E2A43B' }]} /><View style={{ flex: 1 }}><Text style={styles.calendarEventTitle}>{event.title}</Text><Text style={styles.muted}>{event.detail}</Text></View><ChevronRight size={17} color={muted} /></Pressable>)}</ScrollView><Text style={styles.phaseModalFoot}>Calendar shows scheduled classes and assignment dates currently saved in Cohort Hub.</Text></View></View></Modal>
  </>;

  const title = tabs.find(t => t.key === tab)?.label || 'Today';
  return <SafeAreaView style={styles.safe}><StatusBar barStyle="dark-content" /><View style={styles.topbar}>
    <View style={styles.brand}><View style={styles.brandMarkSmall}><Text style={styles.brandMarkText}>C</Text></View><View><Text style={styles.brandName}>cohort hub</Text><Text style={styles.brandSubtitle}>ACCRA TECHNICAL  ·  DIPLOMA IN IT</Text></View></View>
    <View style={styles.topbarActions}><Pressable accessibilityLabel="Open reminders" onPress={() => setNotificationsOpen(true)} style={styles.notificationButton}><Bell size={20} color={ink} strokeWidth={2} />{unreadNotifications.length > 0 && <View style={styles.notificationBadge}><Text style={styles.notificationBadgeText}>{unreadNotifications.length > 9 ? '9+' : unreadNotifications.length}</Text></View>}</Pressable><Pressable accessibilityRole="button" accessibilityLabel="Open your profile" onPress={() => Alert.alert('Your profile', user + '\n' + role + '\n' + syncStatus, [{ text: 'Sign out', style: 'destructive', onPress: signOut }, { text: 'Done' }])} style={styles.avatarShell}><View style={styles.avatar}><Text style={styles.avatarText}>{user.slice(0, 1).toUpperCase()}</Text></View></Pressable></View>
  </View><BlurTargetView ref={blurTargetRef} style={{ flex: 1 }}><ScrollView key={tab} contentContainerStyle={[styles.content, { paddingBottom: 98 }]} showsVerticalScrollIndicator={false}>{tab !== 'schedule' && <Text style={styles.hiddenTitle}>{title}</Text>}{tab === 'schedule' ? renderSchedule() : tab === 'attendance' ? renderAttendance() : tab === 'tasks' ? renderTasks() : tab === 'notes' ? renderNotes() : renderHub()}</ScrollView></BlurTargetView><View style={styles.glassNavShadow}><BlurView blurTarget={blurTargetRef} blurMethod="dimezisBlurView" intensity={45} tint="light" style={styles.glassNav} onLayout={event => setNavWidth(event.nativeEvent.layout.width)}><LinearGradient pointerEvents="none" colors={['rgba(235,245,255,0.16)', 'rgba(154,188,222,0.08)', 'rgba(240,247,255,0.12)']} start={{ x: 0.15, y: 0 }} end={{ x: 0.85, y: 1 }} style={StyleSheet.absoluteFill} /><View pointerEvents="none" style={styles.glassRefraction} /><Animated.View pointerEvents="none" style={[styles.navActiveCapsule, { width: navCellWidth, transform: [{ translateX: navTranslateX }] }]}><View style={styles.activeCapsuleClip}><LinearGradient pointerEvents="none" colors={['rgba(255,255,255,0.88)', 'rgba(248,251,255,0.68)', 'rgba(218,228,240,0.48)', 'rgba(180,198,220,0.34)']} locations={[0, 0.22, 0.68, 1]} start={{ x: 0.05, y: 0 }} end={{ x: 0.92, y: 1 }} style={StyleSheet.absoluteFill} /><LinearGradient pointerEvents="none" colors={['rgba(255,255,255,0.28)', 'rgba(255,255,255,0.03)', 'rgba(121,164,208,0.16)']} start={{ x: 0.15, y: 0 }} end={{ x: 0.95, y: 1 }} style={StyleSheet.absoluteFill} /></View></Animated.View>{tabs.map(t => { const Icon = t.icon; const active = tab === t.key; return <Pressable key={t.key} accessibilityRole="tab" accessibilityLabel={t.label} accessibilityState={{ selected: active }} onPress={() => setTab(t.key)} style={styles.navItem}><View style={styles.navIconWrap}><Icon size={active ? 23 : 22} color={active ? '#1C2630' : '#52677A'} strokeWidth={active ? 2.25 : 1.9} /></View><Text style={[styles.navLabel, active && styles.navLabelOn]}>{t.label}</Text></Pressable>; })}</BlurView></View>{renderPhase3Modals()}<Modal visible={!!editingSlot} transparent animationType="slide" onRequestClose={() => setEditingSlot(null)}><View style={styles.modalShade}><View style={styles.modalCard}><Text style={styles.sectionTitle}>Set room location</Text><Text style={[styles.muted, { marginTop: 5, marginBottom: 14 }]}>{editingSlot?.course} · {editingSlot?.room}. Attendance check-in stays disabled until this lecture room has coordinates.</Text><Text style={styles.fieldLabel}>Latitude</Text><TextInput value={roomLat} onChangeText={setRoomLat} keyboardType="decimal-pad" placeholder="e.g. 40.7128" style={styles.formInput} /><Text style={styles.fieldLabel}>Longitude</Text><TextInput value={roomLon} onChangeText={setRoomLon} keyboardType="decimal-pad" placeholder="e.g. -74.0060" style={styles.formInput} /><Text style={styles.fieldLabel}>Allowed radius (meters)</Text><TextInput value={roomRadius} onChangeText={setRoomRadius} keyboardType="number-pad" placeholder="100" style={styles.formInput} /><View style={styles.modalActions}><Pressable onPress={() => setEditingSlot(null)} style={styles.cancelButton}><Text style={styles.cancelText}>Cancel</Text></Pressable><Pressable onPress={() => { const lat = Number(roomLat), lon = Number(roomLon), r = Number(roomRadius); if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180 || !Number.isFinite(r) || r < 30 || r > 1000) { Alert.alert('Check the values', 'Use valid coordinates and a radius between 30 and 1,000 meters.'); return; } const id = editingSlot!.id; setSlots(xs => xs.map(s => s.id === id ? { ...s, lat, lon, radiusM: r } : s)); setEditingSlot(null); }} style={styles.joinButton}><Text style={styles.joinButtonText}>Save location</Text></Pressable></View></View></View></Modal></SafeAreaView>;
}

const ink = '#172536', muted = '#6F7E8D', blue = '#31577D', paper = '#F7F8F5', line = '#E4E8E2', yellow = '#F4D64E';
const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: paper, paddingTop: (StatusBar.currentHeight || 0) + 7 }, content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 30 }, topbar: { paddingHorizontal: 20, height: 68, paddingTop: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, brand: { flexDirection: 'row', alignItems: 'center', gap: 8 }, brandMark: { width: 44, height: 44, borderRadius: 14, backgroundColor: blue, alignItems: 'center', justifyContent: 'center' }, brandMarkSmall: { width: 30, height: 30, borderRadius: 10, backgroundColor: blue, alignItems: 'center', justifyContent: 'center' }, brandMarkText: { color: 'white', fontWeight: '900', fontSize: 18 }, brandName: { color: ink, fontWeight: '800', fontSize: 17, letterSpacing: -0.5 }, brandSubtitle: { color: muted, fontSize: 8, fontWeight: '800', letterSpacing: 0.7, marginTop: 2 }, avatarShell: { width: 44, height: 44, borderRadius: 23, borderWidth: 1, borderColor: 'rgba(255,255,255,0.9)', backgroundColor: '#FFFFFFA8', alignItems: 'center', justifyContent: 'center', shadowColor: '#52677A', shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }, avatar: { width: 38, height: 38, borderRadius: 20, backgroundColor: '#E5EAF0', alignItems: 'center', justifyContent: 'center' }, avatarText: { color: blue, fontWeight: '800', fontSize: 16 }, hero: { backgroundColor: blue, borderRadius: 26, padding: 23, marginTop: 8, marginBottom: 20, overflow: 'hidden', minHeight: 148, justifyContent: 'center' }, heroEyebrow: { color: '#D7E9F8', fontSize: 10, letterSpacing: 1.8 }, heroOrbLarge: { position: 'absolute', width: 190, height: 190, borderRadius: 95, right: -72, top: -94, backgroundColor: 'rgba(255,255,255,0.10)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }, heroOrbSmall: { position: 'absolute', width: 90, height: 90, borderRadius: 45, right: 28, bottom: -52, backgroundColor: 'rgba(255,255,255,0.08)' }, eyebrow: { fontSize: 11, letterSpacing: 1.35, fontWeight: '800', color: muted, marginBottom: 7 }, heroTitle: { color: 'white', fontWeight: '800', letterSpacing: -0.7, fontSize: 25, marginTop: 5 }, heroMeta: { color: '#E1EAF4', fontSize: 14, marginTop: 5 }, channelHeadingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 17, marginBottom: 9 }, sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 17, marginBottom: 9 }, sectionTitle: { color: ink, fontSize: 18, fontWeight: '800', letterSpacing: -0.35 }, muted: { color: muted, fontSize: 13, lineHeight: 19 }, snapshotRow: { flexDirection: 'row', gap: 8, marginTop: -10, marginBottom: 12 }, statCard: { flex: 1, backgroundColor: 'white', borderRadius: 17, borderWidth: 1, borderColor: line, paddingVertical: 11, paddingHorizontal: 10 }, statValue: { color: ink, fontSize: 22, fontWeight: '900', letterSpacing: -0.5 }, statLabel: { color: muted, fontSize: 10, fontWeight: '700', marginTop: 2 }, taskPeek: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: '#EAF3FA', borderRadius: 17, padding: 12, marginBottom: 14 }, taskPeekIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center' }, taskPeekIconText: { color: blue, fontSize: 17, fontWeight: '900' }, taskPeekTitle: { color: ink, fontSize: 13, fontWeight: '800' }, taskPeekMeta: { color: muted, fontSize: 11, marginTop: 2 }, taskPeekArrow: { color: blue, fontSize: 25, fontWeight: '500', paddingHorizontal: 3 }, dayHeadingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 14 }, currentTime: { color: blue, fontSize: 10, fontWeight: '900', letterSpacing: 0.6 }, heroMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, heroLive: { color: '#DDF3E4', fontSize: 9, fontWeight: '900', letterSpacing: 0.8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', borderRadius: 99, paddingHorizontal: 8, paddingVertical: 4 }, heroCountdown: { color: 'white', fontSize: 12, fontWeight: '800', marginTop: 11 }, dayRow: { gap: 9, paddingVertical: 3 }, dayButton: { width: 57, height: 68, borderRadius: 17, backgroundColor: 'white', borderWidth: 1, borderColor: line, justifyContent: 'center', alignItems: 'center' }, dayButtonOn: { backgroundColor: blue, borderColor: blue }, dayLabel: { color: muted, fontSize: 12, fontWeight: '700' }, dayDate: { color: ink, fontSize: 17, fontWeight: '800', marginTop: 2 }, dayLabelOn: { color: 'white' }, dayHeading: { fontSize: 15, fontWeight: '800', color: ink, marginVertical: 14 }, card: { backgroundColor: 'white', borderWidth: 1, borderColor: line, borderRadius: 17, padding: 15, marginBottom: 10 }, between: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', justifyContent: 'space-between' }, courseTag: { fontSize: 11, letterSpacing: 0.55, color: blue, fontWeight: '800', marginBottom: 5 }, cardTitle: { color: ink, fontWeight: '800', fontSize: 16, letterSpacing: -0.2, marginBottom: 3 }, pill: { overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99, fontSize: 10, fontWeight: '800' }, pillGreen: { color: '#2D7548', backgroundColor: '#E4F2E8' }, pillAmber: { color: '#976000', backgroundColor: '#FFF1D5' }, pillRed: { color: '#A83D32', backgroundColor: '#FCE9E6' }, pillBlue: { color: blue, backgroundColor: '#E8EEF5' }, intro: { marginTop: 8, marginBottom: 19 }, pageTitle: { color: ink, fontSize: 30, fontWeight: '900', letterSpacing: -1, marginBottom: 5 }, hiddenTitle: { display: 'none' }, infoBox: { backgroundColor: '#E8EEF5', borderRadius: 17, padding: 15, flexDirection: 'row', gap: 11, alignItems: 'flex-start', marginBottom: 18 }, infoIcon: { color: blue, fontSize: 22, fontWeight: '800' }, infoTitle: { color: ink, fontWeight: '800', marginBottom: 3 }, attendanceAction: { marginTop: 15, borderTopWidth: 1, borderTopColor: line, paddingTop: 13, flexDirection: 'row', alignItems: 'center', gap: 10 }, smallLabel: { color: muted, fontSize: 10, fontWeight: '800', letterSpacing: 1, marginBottom: 3 }, button: { backgroundColor: blue, borderRadius: 15, paddingVertical: 12, paddingHorizontal: 17, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', shadowColor: '#173856', shadowOpacity: 0.20, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 4 }, buttonText: { color: 'white', fontWeight: '800', fontSize: 13 }, disabled: { opacity: 0.5 }, successText: { color: '#2D7548', fontWeight: '800', fontSize: 14, marginBottom: 2 }, link: { color: blue, fontWeight: '800', fontSize: 13, marginTop: 11 }, headerActionText: { color: blue, fontWeight: '800', fontSize: 13, lineHeight: 18 }, headerActionTarget: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }, checkbox: { width: 25, height: 25, borderWidth: 1.5, borderColor: '#C9D1D9', borderRadius: 8, alignItems: 'center', justifyContent: 'center' }, checkboxOn: { backgroundColor: blue, borderColor: blue }, checkMark: { color: 'white', fontWeight: '900' }, cardDone: { opacity: 0.65 }, strike: { textDecorationLine: 'line-through', color: muted }, noteActions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 3 }, messageCard: { backgroundColor: 'white', borderWidth: 1, borderColor: line, borderRadius: 18, padding: 13, marginBottom: 9 }, ownMessageCard: { borderColor: '#D8E4EF', backgroundColor: '#FCFDFE' }, messageHeader: { flexDirection: 'row', alignItems: 'center', gap: 9 }, messageAvatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#E6EDF4', alignItems: 'center', justifyContent: 'center' }, messageAvatarText: { color: blue, fontSize: 14, fontWeight: '800' }, messageSender: { color: ink, fontSize: 14, fontWeight: '800' }, messageMeta: { color: muted, fontSize: 11, marginTop: 2 }, replyQuote: { marginTop: 10, padding: 9, backgroundColor: '#F1F4F6', borderLeftWidth: 3, borderLeftColor: blue, borderRadius: 9 }, replyQuoteTitle: { color: blue, fontSize: 11, fontWeight: '800', marginBottom: 2 }, replyQuoteText: { color: muted, fontSize: 12 }, messageActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 11 }, reactionRow: { flexDirection: 'row', gap: 6 }, reactionChip: { minHeight: 29, paddingHorizontal: 9, borderRadius: 15, borderWidth: 1, borderColor: line, backgroundColor: '#F8F9FA', alignItems: 'center', justifyContent: 'center' }, reactionChipOn: { backgroundColor: '#E8F0F7', borderColor: '#9EB6CC' }, reactionText: { color: ink, fontSize: 12, fontWeight: '700' }, replyButton: { paddingVertical: 5, paddingHorizontal: 8 }, replyButtonText: { color: blue, fontWeight: '800', fontSize: 12 }, olderMessages: { alignItems: 'center', paddingVertical: 8, marginBottom: 6 }, replyingBar: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#EAF0F5', borderRadius: 12, padding: 10, marginTop: 8 }, replyingTitle: { color: blue, fontSize: 11, fontWeight: '800' }, replyingBody: { color: muted, fontSize: 12, marginTop: 2 }, topbarActions: { flexDirection: "row", alignItems: "center", gap: 9 }, notificationButton: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: line, backgroundColor: "white", alignItems: "center", justifyContent: "center", position: "relative" }, notificationBadge: { position: "absolute", right: -3, top: -3, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: "#C95348", alignItems: "center", justifyContent: "center", paddingHorizontal: 3 }, notificationBadgeText: { color: "white", fontSize: 9, fontWeight: "900" }, progressCard: { backgroundColor: "white", borderWidth: 1, borderColor: line, borderRadius: 19, padding: 15, marginBottom: 13 }, progressStats: { flexDirection: "row", gap: 14, marginTop: 11 }, progressStat: { flex: 1 }, progressValue: { color: ink, fontSize: 24, fontWeight: "900", letterSpacing: -0.7 }, progressTrack: { height: 6, backgroundColor: "#E8EDF1", borderRadius: 4, overflow: "hidden", marginTop: 6 }, progressFill: { height: 6, backgroundColor: "#4D9A76", borderRadius: 4 }, progressHint: { color: muted, fontSize: 10, marginTop: 5 }, taskOverview: { flexDirection: "row", backgroundColor: "white", borderWidth: 1, borderColor: line, borderRadius: 16, paddingVertical: 12, marginBottom: 12 }, taskOverviewItem: { flex: 1, alignItems: "center", justifyContent: "center" }, taskOverviewNumber: { color: ink, fontSize: 21, fontWeight: "900" }, emptyStateIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: "#EAF3FA", alignItems: "center", justifyContent: "center", marginBottom: 10 }, resourceSearch: { minHeight: 46, flexDirection: "row", alignItems: "center", gap: 9, backgroundColor: "white", borderWidth: 1, borderColor: line, borderRadius: 14, paddingHorizontal: 12, marginBottom: 10 }, resourceSearchInput: { flex: 1, color: ink, fontSize: 14, paddingVertical: 9 }, resourceFilter: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: "white", borderWidth: 1, borderColor: line, borderRadius: 99, paddingVertical: 8, paddingHorizontal: 11, marginBottom: 10 }, resourceFilterOn: { backgroundColor: blue, borderColor: blue }, resourceFilterText: { color: blue, fontSize: 11, fontWeight: "800" }, phaseModalShade: { flex: 1, backgroundColor: "rgba(11,22,34,0.42)", justifyContent: "flex-end" }, phaseModalCard: { backgroundColor: paper, borderTopLeftRadius: 25, borderTopRightRadius: 25, padding: 20, paddingBottom: 28, maxHeight: "88%" }, calendarModalCard: { maxHeight: "94%" }, phaseModalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }, phaseCloseButton: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: "white", borderWidth: 1, borderColor: line }, phaseModalFoot: { color: muted, fontSize: 10, lineHeight: 15, textAlign: "center", marginTop: 12 }, markReadButton: { alignSelf: "flex-end", paddingBottom: 4 }, notificationList: { flexGrow: 0, marginTop: 5 }, notificationCard: { flexDirection: "row", alignItems: "flex-start", gap: 10, backgroundColor: "white", borderWidth: 1, borderColor: line, borderRadius: 15, padding: 12, marginBottom: 8 }, notificationCardUnread: { borderColor: "#BED1E1", backgroundColor: "#F4F8FB" }, notificationIcon: { width: 34, height: 34, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#EAF3FA" }, notificationTitle: { color: ink, fontSize: 13, fontWeight: "800", flex: 1 }, unreadDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: blue, marginTop: 4 }, calendarMonthHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginVertical: 9 }, calendarArrow: { width: 38, height: 38, borderRadius: 19, backgroundColor: "white", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: line }, calendarMonthTitle: { color: ink, fontSize: 17, fontWeight: "800" }, calendarGrid: { flexDirection: "row", flexWrap: "wrap", backgroundColor: "white", borderRadius: 18, paddingVertical: 8, paddingHorizontal: 4, borderWidth: 1, borderColor: line }, calendarWeekday: { width: "14.2857%", height: 26, alignItems: "center", justifyContent: "center" }, calendarWeekdayText: { color: muted, fontSize: 10, fontWeight: "800" }, calendarDateCell: { width: "14.2857%", height: 45, alignItems: "center", justifyContent: "center", borderRadius: 12 }, calendarDateSelected: { backgroundColor: blue }, calendarDateToday: { borderWidth: 1, borderColor: blue }, calendarDateText: { color: ink, fontSize: 12, fontWeight: "700" }, calendarDateTextSelected: { color: "white" }, calendarDots: { position: "absolute", flexDirection: "row", gap: 2, bottom: 4, minHeight: 4 }, calendarDot: { width: 4, height: 4, borderRadius: 2 }, calendarLegend: { flexDirection: "row", justifyContent: "center", gap: 20, marginTop: 9 }, calendarLegendText: { color: muted, fontSize: 10 }, calendarAgendaTitle: { color: ink, fontSize: 15, fontWeight: "800", marginTop: 16, marginBottom: 8 }, calendarAgenda: { flexGrow: 0, minHeight: 34, maxHeight: 160 }, calendarEvent: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "white", borderRadius: 13, borderWidth: 1, borderColor: line, padding: 11, marginBottom: 7 }, calendarEventMark: { width: 7, height: 30, borderRadius: 4 }, calendarEventTitle: { color: ink, fontSize: 13, fontWeight: "800" }, inlineIconLabel: { flexDirection: "row", alignItems: "center", gap: 6 }, manageMembers: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "white", borderWidth: 1, borderColor: line, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 8 }, manageMembersText: { color: ink, fontSize: 12, fontWeight: "700" }, attachmentTile: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#F2F5F7", borderRadius: 12, padding: 10, marginTop: 9 }, attachmentIcon: { width: 28, height: 28, alignItems: "center", justifyContent: "center" }, attachmentName: { color: ink, fontSize: 13, fontWeight: "700" }, attachmentMeta: { color: muted, fontSize: 10, marginTop: 2 }, pendingAttachmentRow: { gap: 7, paddingTop: 8 }, pendingAttachment: { maxWidth: 210, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#E8EEF5", borderRadius: 14, paddingVertical: 6, paddingHorizontal: 10 }, pendingAttachmentName: { flexShrink: 1, color: ink, fontSize: 11, fontWeight: "700" }, removeAttachment: { color: muted, fontSize: 18, fontWeight: "800" }, composerIconButton: { width: 46, height: 46, borderRadius: 23, backgroundColor: "white", borderWidth: 1, borderColor: line, alignItems: "center", justifyContent: "center" }, composerPlus: { color: ink, fontSize: 27, lineHeight: 31, fontWeight: "400" }, sendIconButton: { width: 48, height: 48, borderRadius: 24, backgroundColor: blue, alignItems: "center", justifyContent: "center", shadowColor: "#173856", shadowOpacity: 0.2, shadowRadius: 7, shadowOffset: { width: 0, height: 3 }, elevation: 3 }, sendArrow: { color: "white", fontSize: 28, fontWeight: "600", lineHeight: 32 }, channelRow: { gap: 8, paddingBottom: 15 }, channel: { backgroundColor: 'white', borderWidth: 1, borderColor: line, paddingHorizontal: 13, paddingVertical: 9, borderRadius: 99 }, channelOn: { backgroundColor: blue, borderColor: blue }, channelText: { color: ink, fontWeight: '700', fontSize: 13 }, channelTextOn: { color: 'white' }, messageText: { color: ink, fontSize: 15, lineHeight: 22, marginTop: 10 }, composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 8 }, input: { flex: 1, minHeight: 45, maxHeight: 110, backgroundColor: 'white', borderColor: line, borderWidth: 1, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 11, color: ink }, sendButton: { backgroundColor: blue, borderRadius: 16, paddingHorizontal: 18, paddingVertical: 13, borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', shadowColor: '#173856', shadowOpacity: 0.18, shadowRadius: 7, shadowOffset: { width: 0, height: 3 }, elevation: 3 }, folderTile: { backgroundColor: 'white', borderWidth: 1, borderRadius: 22, padding: 16, marginBottom: 13, overflow: 'hidden', shadowColor: '#40566B', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2 }, folderTab: { position: 'absolute', width: 55, height: 10, top: -1, left: 19, borderBottomLeftRadius: 8, borderBottomRightRadius: 8 }, folderTileTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14 }, folderGraphic: { width: 60, height: 47, borderRadius: 13, alignItems: 'center', justifyContent: 'center', shadowColor: '#334', shadowOpacity: 0.18, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } }, folderGlyph: { color: 'rgba(255,255,255,0.9)', fontSize: 34, fontWeight: '900', lineHeight: 39 }, folderCount: { minWidth: 50, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 }, folderCountText: { fontSize: 16, fontWeight: '900' }, folderCountLabel: { fontSize: 8, fontWeight: '900', letterSpacing: 0.7 }, folderTitle: { color: ink, fontSize: 17, fontWeight: '800', letterSpacing: -0.35, marginBottom: 13 }, folderTileFooter: { borderTopWidth: 1, borderTopColor: 'rgba(30,50,70,0.08)', paddingTop: 11, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, folderOpenText: { fontSize: 9, fontWeight: '900', letterSpacing: 1.1 }, folderArrow: { fontSize: 17, fontWeight: '800' }, glassNavShadow: { position: 'absolute', left: 16, right: 16, bottom: 12, borderRadius: 999, shadowColor: '#738398', shadowOffset: { width: 0, height: 9 }, shadowOpacity: 0.28, shadowRadius: 20, elevation: 18, zIndex: 20 }, glassNav: { height: 78, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.85)', backgroundColor: 'rgba(190,212,238,0.40)', overflow: 'hidden', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 7, paddingVertical: 8 }, glassRefraction: { position: 'absolute', left: -25, top: -48, width: 240, height: 122, borderRadius: 80, backgroundColor: 'rgba(255,255,255,0.16)', transform: [{ rotate: '-12deg' }] }, navActiveCapsule: { position: 'absolute', left: 7, top: 10, bottom: 10, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.95)', backgroundColor: 'rgba(225,234,245,0.18)', shadowColor: '#B9D1EC', shadowOpacity: 0.42, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 6 }, activeCapsuleClip: { position: 'absolute', top: 1, left: 1, right: 1, bottom: 1, borderRadius: 999, overflow: 'hidden' }, navItem: { alignItems: 'center', justifyContent: 'center', flex: 1, height: 58, borderRadius: 32, overflow: 'hidden', marginHorizontal: 1 }, navItemOn: { backgroundColor: 'rgba(246,249,253,0.52)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,1)', shadowColor: '#637991', shadowOpacity: 0.34, shadowRadius: 15, shadowOffset: { width: 0, height: 5 }, elevation: 8 }, navIconWrap: { width: 44, height: 29, borderRadius: 16, alignItems: 'center', justifyContent: 'center' }, navIconWrapOn: { backgroundColor: 'transparent' }, navIcon: { color: '#596571', fontSize: 23, fontWeight: '500' }, navIconOn: { color: '#1C2630', fontSize: 26 }, navLabel: { color: '#526273', fontSize: 11, fontWeight: '700', marginTop: 1 }, navLabelOn: { color: '#1C2630', fontWeight: '900' }, joinWrap: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 32 }, joinEyebrow: { color: blue, fontSize: 11, fontWeight: '900', letterSpacing: 1.5, marginTop: 45, marginBottom: 10 }, joinTitle: { color: ink, fontSize: 41, lineHeight: 44, fontWeight: '900', letterSpacing: -1.8, maxWidth: 340 }, joinText: { color: muted, fontSize: 16, lineHeight: 24, marginTop: 12, marginBottom: 25, maxWidth: 330 }, joinCard: { backgroundColor: 'white', padding: 18, borderRadius: 20, borderWidth: 1, borderColor: line }, fieldLabel: { color: ink, fontWeight: '700', fontSize: 13, marginBottom: 7, marginTop: 4 }, formInput: { backgroundColor: paper, borderWidth: 1, borderColor: line, borderRadius: 12, height: 48, paddingHorizontal: 13, fontSize: 15, marginBottom: 13, color: ink }, roleRow: { flexDirection: 'row', gap: 6, marginBottom: 16 }, roleChoice: { flex: 1, paddingVertical: 10, paddingHorizontal: 3, borderRadius: 11, backgroundColor: paper, borderWidth: 1, borderColor: line, alignItems: 'center' }, roleChoiceOn: { backgroundColor: '#E8EEF5', borderColor: blue }, roleText: { color: muted, fontSize: 10, fontWeight: '700' }, roleTextOn: { color: blue }, joinButton: { height: 52, borderRadius: 16, backgroundColor: blue, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.20)', shadowColor: '#173856', shadowOpacity: 0.22, shadowRadius: 9, shadowOffset: { width: 0, height: 4 }, elevation: 4 }, joinButtonText: { color: 'white', fontSize: 15, fontWeight: '800', letterSpacing: 0.15 }, demoHint: { color: muted, fontSize: 11, textAlign: 'center', marginTop: 12 }, joinFoot: { color: muted, textAlign: 'center', fontSize: 12, marginTop: 20 }, modalShade: { flex: 1, backgroundColor: 'rgba(11,22,34,0.45)', justifyContent: 'flex-end' }, modalCard: { backgroundColor: 'white', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 22, paddingBottom: 32 }, modalActions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 }, cancelButton: { height: 50, paddingHorizontal: 18, borderRadius: 13, backgroundColor: paper, justifyContent: 'center' }, cancelText: { color: ink, fontWeight: '700' }
});





