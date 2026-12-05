import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Linking, Modal, Pressable, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native';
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

type Tab = 'schedule' | 'attendance' | 'tasks' | 'notes' | 'hub';
type Slot = { id: string; day: number; start: string; end: string; course: string; title: string; room: string; lecturer: string; status: 'On time' | 'Venue changed' | 'Cancelled'; lat?: number; lon?: number; radiusM: number };
type Assignment = { id: string; course: string; title: string; due: string; format: string; done: boolean };
type Note = { id: string; course_key: string; title: string; file_name: string; storage_path: string; mime_type: string; file_size: number; uploaded_by: string; uploaded_by_name: string; verified: boolean; created_at: string };
type Message = { id: string; user_id: string; channel: string; body: string; created_at: string; cohort_members?: { display_name: string; role: string } | null };
type Member = { user_id: string; display_name: string; role: 'Student' | 'Course rep' | 'Cohort admin' };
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
const tabs: { key: Tab; label: string; icon: string }[] = [{ key: 'schedule', label: 'Today', icon: '▦' }, { key: 'attendance', label: 'Attend', icon: '◉' }, { key: 'tasks', label: 'Tasks', icon: '☑' }, { key: 'notes', label: 'Notes', icon: '▤' }, { key: 'hub', label: 'Hub', icon: '☷' }];
const dayName = (n: number) => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][n];
const dateForWeekday = (weekday: number) => { const today = new Date(); const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate()); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) + weekday - 1); return monday; };
const mins = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const localDateKey = (d: Date) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
const countdownLabel = (n: number) => n <= 0 ? 'Starting now' : n < 60 ? 'Starts in ' + n + ' min' : 'Starts in ' + Math.floor(n / 60) + ' hr' + (n % 60 ? ' ' + (n % 60) + ' min' : '');
function distanceMeters(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) { const R = 6371000, rad = (v: number) => v * Math.PI / 180; const dLat = rad(b.latitude - a.latitude), dLon = rad(b.longitude - a.longitude); const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2; return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x)); }

export default function App() {
  const blurTargetRef = useRef<React.ElementRef<typeof View> | null>(null);
  const [tab, setTab] = useState<Tab>('schedule');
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
  const [notes, setNotes] = useState<Note[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [activeCourse, setActiveCourse] = useState<string | null>(null);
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
    setCheckin(d.checkin || {});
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
    const snapshot = { slots, assignments, checkin };
    void (async () => { await writeSnapshot(sessionUserId, snapshot); const result = await syncSnapshots(sessionUserId); setSyncStatus(result.message); })().catch(() => setSyncStatus('Saved locally; sync will retry'));
  }, [sessionUserId, memberVerified, cacheReady, slots, assignments, checkin]);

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
    else setMessages(((data || []) as Message[]).reverse());
    setChatBusy(false);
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
    if (!body || !supabase || !cohortId || !sessionUserId) return;
    setChatBusy(true);
    const { error } = await supabase.from('cohort_messages').insert({
      cohort_id: cohortId, user_id: sessionUserId, channel, body,
    });
    if (error) Alert.alert('Message not sent', error.message);
    else { setDraft(''); await refreshMessages(); }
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
      {attendance && <View style={styles.attendanceAction}>{getCheckin(s) ? <View style={{ flex: 1 }}><Text style={styles.successText}>✓  Present</Text><Text style={styles.muted}>Checked in {new Date(getCheckin(s)!).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Text></View> : <><View style={{ flex: 1 }}><Text style={styles.smallLabel}>ROOM CHECK-IN</Text><Text style={styles.muted}>{s.lat == null ? 'Room GPS needs admin setup' : 'Within ' + s.radiusM + ' m of ' + s.room}</Text></View><Pressable disabled={locationBusy || s.lat == null} onPress={() => markAttendance(s)} style={[styles.button, (locationBusy || s.lat == null) && styles.disabled]}><Text style={styles.buttonText}>{locationBusy ? 'Checking…' : 'Check in'}</Text></Pressable></>}</View>}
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
    <Pressable onPress={() => setTab('tasks')} accessibilityRole="button" style={styles.taskPeek}><View style={styles.taskPeekIcon}><Text style={styles.taskPeekIconText}>✓</Text></View><View style={{ flex: 1 }}><Text style={styles.taskPeekTitle}>{pendingAssignments.length ? pendingAssignments.length + ' pending task' + (pendingAssignments.length === 1 ? '' : 's') : 'No pending tasks'}</Text><Text style={styles.taskPeekMeta}>{pendingAssignments[0] ? pendingAssignments[0].title + ' · due ' + new Date(pendingAssignments[0].due).toLocaleDateString([], { month: 'short', day: 'numeric' }) : 'Your assignments will appear here.'}</Text></View><Text style={styles.taskPeekArrow}>›</Text></Pressable>
    {section('Your timetable', <Text style={styles.muted}>This week</Text>)}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayRow}>{[1, 2, 3, 4, 5].map(d => { const date = dateForWeekday(d); return <Pressable key={d} onPress={() => setSelectedDay(d)} style={[styles.dayButton, selectedDay === d && styles.dayButtonOn]}><Text style={[styles.dayLabel, selectedDay === d && styles.dayLabelOn]}>{dayName(d).slice(0, 3)}</Text><Text style={[styles.dayDate, selectedDay === d && styles.dayLabelOn]}>{date.getDate()}</Text></Pressable>; })}</ScrollView>
    <View style={styles.dayHeadingRow}><Text style={styles.dayHeading}>{dayName(selectedDay)}</Text>{selectedDay === now.getDay() && <Text style={styles.currentTime}>NOW · {now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Text>}</View>{todays.length ? todays.map(s => renderSlot(s)) : card(<Text style={styles.muted}>No classes scheduled for {dayName(selectedDay)}.</Text>)}
  </>;

  const renderAttendance = () => <>
    <View style={styles.intro}><Text style={styles.eyebrow}>IN-PERSON CHECK-IN</Text><Text style={styles.pageTitle}>Attendance</Text><Text style={styles.muted}>Check in while you are near the lecture room. Location is only requested when you tap Check in.</Text></View>
    <View style={styles.infoBox}><Text style={styles.infoIcon}>⌖</Text><View style={{ flex: 1 }}><Text style={styles.infoTitle}>Room proximity required</Text><Text style={styles.muted}>Check-in opens 15 minutes before class and closes 15 minutes after. Your device location is checked once and not tracked in the background.</Text></View></View>
    {section('Today’s lectures')}{todays.length ? todays.map(s => renderSlot(s, true)) : card(<Text style={styles.muted}>No lectures scheduled today.</Text>)}
    {role === 'Cohort admin' && <>{section('Room setup')}<Text style={styles.muted}>Add the room coordinates to enable check-in. Get the latitude and longitude from a map pin inside each lecture room.</Text></>}
  </>;

  const renderTasks = () => <>
    <View style={styles.intro}><Text style={styles.eyebrow}>STAY ON TOP OF IT</Text><Text style={styles.pageTitle}>Assignments</Text><Text style={styles.muted}>Your progress is saved on this device.</Text></View>
    {section('Upcoming', <Text style={styles.muted}>{assignments.filter(a => !a.done).length} left</Text>)}
    {assignments.map(a => <Pressable key={a.id} onPress={() => setAssignments(xs => xs.map(x => x.id === a.id ? { ...x, done: !x.done } : x))} style={[styles.card, a.done && styles.cardDone]}><View style={styles.between}><View style={{ flex: 1 }}><Text style={styles.courseTag}>{a.course}  ·  {a.done ? 'COMPLETED' : 'DUE ' + new Date(a.due).toLocaleDateString([], { month: 'short', day: 'numeric' })}</Text><Text style={[styles.cardTitle, a.done && styles.strike]}>{a.title}</Text><Text style={styles.muted}>{a.format}</Text></View><View style={[styles.checkbox, a.done && styles.checkboxOn]}>{a.done && <Text style={styles.checkMark}>✓</Text>}</View></View></Pressable>)}
  </>;

  const renderNotes = () => {
    if (!activeCourse) return <>
      <View style={styles.intro}><Text style={styles.eyebrow}>SHARED STUDY MATERIAL</Text><Text style={styles.pageTitle}>Course folders</Text><Text style={styles.muted}>Choose a course to browse or upload its class notes.</Text></View>
      {Object.keys(C).map(course => {
        const count = notes.filter(note => note.course_key === course).length;
        const tone = folderPalette[course];
        return <Pressable key={course} onPress={() => setActiveCourse(course)} style={[styles.folderTile, { backgroundColor: tone.bg, borderColor: tone.accent + '55' }]}>
          <View style={[styles.folderTab, { backgroundColor: tone.accent }]} />
          <View style={styles.folderTileTop}>
            <LinearGradient colors={[tone.accent, tone.dark] as const} start={{ x: 0.1, y: 0 }} end={{ x: 1, y: 1 }} style={styles.folderGraphic}><Text style={styles.folderGlyph}>▱</Text></LinearGradient>
            <View style={[styles.folderCount, { backgroundColor: 'rgba(255,255,255,0.72)' }]}><Text style={[styles.folderCountText, { color: tone.dark }]}>{count}</Text><Text style={[styles.folderCountLabel, { color: tone.dark }]}>{count === 1 ? 'FILE' : 'FILES'}</Text></View>
          </View>
          <Text style={[styles.courseTag, { color: tone.dark }]}>{course}</Text>
          <Text style={styles.folderTitle}>{C[course as keyof typeof C]}</Text>
          <View style={styles.folderTileFooter}><Text style={[styles.folderOpenText, { color: tone.dark }]}>OPEN FOLDER</Text><Text style={[styles.folderArrow, { color: tone.dark }]}>↗</Text></View>
        </Pressable>;
      })}
    </>;
    const courseNotes = notes.filter(note => note.course_key === activeCourse);
    return <>
      <View style={styles.intro}><Pressable onPress={() => setActiveCourse(null)}><Text style={styles.link}>‹  All courses</Text></Pressable><Text style={styles.eyebrow}>{activeCourse}</Text><Text style={styles.pageTitle}>{C[activeCourse as keyof typeof C]}</Text><Text style={styles.muted}>Files in this course folder are shared with your cohort.</Text></View>
      <View style={styles.between}><Text style={styles.sectionTitle}>Course notes</Text><Pressable disabled={uploadBusy} onPress={() => void uploadNote()} style={styles.sendButton}><Text style={styles.buttonText}>{uploadBusy ? 'Uploading…' : '＋ Upload'}</Text></Pressable></View>
      <Text style={[styles.muted, { marginBottom: 12 }]}>PDF, Word, PowerPoint, text, JPG or PNG · up to 20 MB</Text>
      {notesBusy ? <Text style={styles.muted}>Loading notes…</Text> : courseNotes.length === 0 ? <View style={styles.card}><Text style={styles.muted}>This folder is empty. Upload the first note for {activeCourse}.</Text></View> : courseNotes.map(note => <View key={note.id} style={styles.card}>
        <View style={styles.between}><View style={{ flex: 1 }}><Text style={styles.courseTag}>{note.verified ? 'REVIEWED' : 'CLASS RESOURCE'}</Text><Text style={styles.cardTitle}>{note.title}</Text><Text style={styles.muted}>{note.file_name}</Text><Text style={styles.muted}>By {note.uploaded_by_name || 'Classmate'} · {new Date(note.created_at).toLocaleDateString([], { month: 'short', day: 'numeric' })} · {Math.max(1, Math.round(note.file_size / 1024))} KB</Text></View>{note.verified && pill('Verified', 'green')}</View>
        <View style={styles.noteActions}><Pressable onPress={() => void openNote(note)}><Text style={styles.link}>Open / download</Text></Pressable>{role !== 'Student' && <Pressable onPress={() => void verifyNote(note)}><Text style={styles.link}>{note.verified ? 'Remove review' : 'Mark reviewed'}</Text></Pressable>}</View>
      </View>)}
    </>;
  };

  const renderHub = () => <>
    <View style={styles.intro}><Text style={styles.eyebrow}>COHORT CONVERSATION</Text><Text style={styles.pageTitle}>Class hub</Text><Text style={styles.muted}>{role === 'Student' ? 'Chat with classmates in course channels. Reps post class announcements.' : role === 'Course rep' ? 'Post class announcements, chat in course channels, and review shared notes.' : 'Manage class roles, post announcements, and moderate shared learning resources.'}</Text></View>
    {role === 'Cohort admin' && <>{section('Class members', <Text style={styles.muted}>{members.length} members</Text>)}{members.map(member => <View key={member.user_id} style={[styles.card, styles.between]}><View style={{ flex: 1 }}><Text style={styles.cardTitle}>{member.display_name || 'Student'}</Text><Text style={styles.muted}>{member.role}</Text></View><Pressable onPress={() => inviteRoleOptions(member)}><Text style={styles.link}>Change role</Text></Pressable></View>)}</>}
    <View style={styles.between}>{section('Channels')}<Pressable onPress={() => void refreshMessages()}><Text style={styles.link}>{chatBusy ? 'Loading…' : 'Refresh'}</Text></Pressable></View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.channelRow}>{['announcements', ...Object.keys(C)].map(c => <Pressable key={c} onPress={() => setChannel(c)} style={[styles.channel, channel === c && styles.channelOn]}><Text style={[styles.channelText, channel === c && styles.channelTextOn]}>{c === 'announcements' ? 'Announcements' : c}</Text></Pressable>)}</ScrollView>
    {messages.length === 0 && !chatBusy ? <View style={styles.card}><Text style={styles.muted}>No messages here yet. Start the conversation.</Text></View> : messages.map(message => {
      const sender = message.cohort_members;
      return <View key={message.id} style={styles.card}><View style={styles.between}><View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7 }}><Text style={styles.cardTitle}>{sender?.display_name || 'Classmate'}</Text>{sender && sender.role !== 'Student' && pill(sender.role, 'green')}</View><Text style={styles.muted}>{new Date(message.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Text></View><Text style={styles.messageText}>{message.body}</Text></View>;
    })}
    {channel === 'announcements' && role === 'Student' ? <Text style={[styles.muted, { marginBottom: 12 }]}>Only class reps and admins can post announcements. Choose a course channel to message.</Text> : <View style={styles.composer}><TextInput value={draft} onChangeText={setDraft} placeholder={'Message ' + (channel === 'announcements' ? 'announcements' : channel)} placeholderTextColor="#8895A3" style={styles.input} multiline /><Pressable disabled={chatBusy || !draft.trim()} style={[styles.sendButton, chatBusy && styles.disabled]} onPress={() => void sendMessage()}><Text style={styles.buttonText}>{chatBusy ? 'Sending…' : 'Send'}</Text></Pressable></View>}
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

  const title = tabs.find(t => t.key === tab)?.label || 'Today';
  return <SafeAreaView style={styles.safe}><StatusBar barStyle="dark-content" /><View style={styles.topbar}>
    <View style={styles.brand}><View style={styles.brandMarkSmall}><Text style={styles.brandMarkText}>C</Text></View><View><Text style={styles.brandName}>cohort hub</Text><Text style={styles.brandSubtitle}>ACCRA TECHNICAL  ·  DIPLOMA IN IT</Text></View></View>
    <Pressable onPress={() => Alert.alert('Your profile', user + '\n' + role + '\n' + syncStatus, [{ text: 'Sign out', style: 'destructive', onPress: signOut }, { text: 'Done' }])} style={styles.avatarShell}><View style={styles.avatar}><Text style={styles.avatarText}>{user.slice(0, 1).toUpperCase()}</Text></View></Pressable>
  </View><BlurTargetView ref={blurTargetRef} style={{ flex: 1 }}><ScrollView key={tab} contentContainerStyle={[styles.content, { paddingBottom: 112 }]} showsVerticalScrollIndicator={false}>{tab !== 'schedule' && <Text style={styles.hiddenTitle}>{title}</Text>}{tab === 'schedule' ? renderSchedule() : tab === 'attendance' ? renderAttendance() : tab === 'tasks' ? renderTasks() : tab === 'notes' ? renderNotes() : renderHub()}</ScrollView></BlurTargetView><View style={styles.glassNavShadow}><BlurView blurTarget={blurTargetRef} blurMethod="dimezisBlurView" intensity={92} tint="light" style={styles.glassNav}><LinearGradient pointerEvents="none" colors={['rgba(255,255,255,0.24)', 'rgba(255,255,255,0.04)', 'rgba(255,255,255,0.12)']} start={{ x: 0.15, y: 0 }} end={{ x: 0.85, y: 1 }} style={StyleSheet.absoluteFill} /><View pointerEvents="none" style={styles.glassHighlight} /><View pointerEvents="none" style={styles.glassRefraction} />{tabs.map(t => <Pressable key={t.key} onPress={() => setTab(t.key)} style={[styles.navItem, tab === t.key && styles.navItemOn]}><View style={styles.navIconWrap}><Text style={[styles.navIcon, tab === t.key && styles.navIconOn]}>{t.icon}</Text></View><Text style={[styles.navLabel, tab === t.key && styles.navLabelOn]}>{t.label}</Text></Pressable>)}</BlurView></View><Modal visible={!!editingSlot} transparent animationType="slide" onRequestClose={() => setEditingSlot(null)}><View style={styles.modalShade}><View style={styles.modalCard}><Text style={styles.sectionTitle}>Set room location</Text><Text style={[styles.muted, { marginTop: 5, marginBottom: 14 }]}>{editingSlot?.course} · {editingSlot?.room}. Attendance check-in stays disabled until this lecture room has coordinates.</Text><Text style={styles.fieldLabel}>Latitude</Text><TextInput value={roomLat} onChangeText={setRoomLat} keyboardType="decimal-pad" placeholder="e.g. 40.7128" style={styles.formInput} /><Text style={styles.fieldLabel}>Longitude</Text><TextInput value={roomLon} onChangeText={setRoomLon} keyboardType="decimal-pad" placeholder="e.g. -74.0060" style={styles.formInput} /><Text style={styles.fieldLabel}>Allowed radius (meters)</Text><TextInput value={roomRadius} onChangeText={setRoomRadius} keyboardType="number-pad" placeholder="100" style={styles.formInput} /><View style={styles.modalActions}><Pressable onPress={() => setEditingSlot(null)} style={styles.cancelButton}><Text style={styles.cancelText}>Cancel</Text></Pressable><Pressable onPress={() => { const lat = Number(roomLat), lon = Number(roomLon), r = Number(roomRadius); if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180 || !Number.isFinite(r) || r < 30 || r > 1000) { Alert.alert('Check the values', 'Use valid coordinates and a radius between 30 and 1,000 meters.'); return; } const id = editingSlot!.id; setSlots(xs => xs.map(s => s.id === id ? { ...s, lat, lon, radiusM: r } : s)); setEditingSlot(null); }} style={styles.joinButton}><Text style={styles.joinButtonText}>Save location</Text></Pressable></View></View></View></Modal></SafeAreaView>;
}

const ink = '#172536', muted = '#6F7E8D', blue = '#31577D', paper = '#F7F8F5', line = '#E4E8E2', yellow = '#F4D64E';
const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: paper }, content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 30 }, topbar: { paddingHorizontal: 20, height: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, brand: { flexDirection: 'row', alignItems: 'center', gap: 8 }, brandMark: { width: 44, height: 44, borderRadius: 14, backgroundColor: blue, alignItems: 'center', justifyContent: 'center' }, brandMarkSmall: { width: 30, height: 30, borderRadius: 10, backgroundColor: blue, alignItems: 'center', justifyContent: 'center' }, brandMarkText: { color: 'white', fontWeight: '900', fontSize: 18 }, brandName: { color: ink, fontWeight: '800', fontSize: 17, letterSpacing: -0.5 }, brandSubtitle: { color: muted, fontSize: 8, fontWeight: '800', letterSpacing: 0.7, marginTop: 2 }, avatarShell: { width: 44, height: 44, borderRadius: 23, borderWidth: 1, borderColor: 'rgba(255,255,255,0.9)', backgroundColor: '#FFFFFFA8', alignItems: 'center', justifyContent: 'center', shadowColor: '#52677A', shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }, avatar: { width: 38, height: 38, borderRadius: 20, backgroundColor: '#E5EAF0', alignItems: 'center', justifyContent: 'center' }, avatarText: { color: blue, fontWeight: '800', fontSize: 16 }, hero: { backgroundColor: blue, borderRadius: 26, padding: 23, marginTop: 8, marginBottom: 20, overflow: 'hidden', minHeight: 148, justifyContent: 'center' }, heroEyebrow: { color: '#D7E9F8', fontSize: 10, letterSpacing: 1.8 }, heroOrbLarge: { position: 'absolute', width: 190, height: 190, borderRadius: 95, right: -72, top: -94, backgroundColor: 'rgba(255,255,255,0.10)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }, heroOrbSmall: { position: 'absolute', width: 90, height: 90, borderRadius: 45, right: 28, bottom: -52, backgroundColor: 'rgba(255,255,255,0.08)' }, eyebrow: { fontSize: 11, letterSpacing: 1.35, fontWeight: '800', color: muted, marginBottom: 7 }, heroTitle: { color: 'white', fontWeight: '800', letterSpacing: -0.7, fontSize: 25, marginTop: 5 }, heroMeta: { color: '#E1EAF4', fontSize: 14, marginTop: 5 }, sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 17, marginBottom: 9 }, sectionTitle: { color: ink, fontSize: 18, fontWeight: '800', letterSpacing: -0.35 }, muted: { color: muted, fontSize: 13, lineHeight: 19 }, snapshotRow: { flexDirection: 'row', gap: 8, marginTop: -10, marginBottom: 12 }, statCard: { flex: 1, backgroundColor: 'white', borderRadius: 17, borderWidth: 1, borderColor: line, paddingVertical: 11, paddingHorizontal: 10 }, statValue: { color: ink, fontSize: 22, fontWeight: '900', letterSpacing: -0.5 }, statLabel: { color: muted, fontSize: 10, fontWeight: '700', marginTop: 2 }, taskPeek: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: '#EAF3FA', borderRadius: 17, padding: 12, marginBottom: 14 }, taskPeekIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center' }, taskPeekIconText: { color: blue, fontSize: 17, fontWeight: '900' }, taskPeekTitle: { color: ink, fontSize: 13, fontWeight: '800' }, taskPeekMeta: { color: muted, fontSize: 11, marginTop: 2 }, taskPeekArrow: { color: blue, fontSize: 25, fontWeight: '500', paddingHorizontal: 3 }, dayHeadingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 14 }, currentTime: { color: blue, fontSize: 10, fontWeight: '900', letterSpacing: 0.6 }, heroMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, heroLive: { color: '#DDF3E4', fontSize: 9, fontWeight: '900', letterSpacing: 0.8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', borderRadius: 99, paddingHorizontal: 8, paddingVertical: 4 }, heroCountdown: { color: 'white', fontSize: 12, fontWeight: '800', marginTop: 11 }, dayRow: { gap: 9, paddingVertical: 3 }, dayButton: { width: 57, height: 68, borderRadius: 17, backgroundColor: 'white', borderWidth: 1, borderColor: line, justifyContent: 'center', alignItems: 'center' }, dayButtonOn: { backgroundColor: blue, borderColor: blue }, dayLabel: { color: muted, fontSize: 12, fontWeight: '700' }, dayDate: { color: ink, fontSize: 17, fontWeight: '800', marginTop: 2 }, dayLabelOn: { color: 'white' }, dayHeading: { fontSize: 15, fontWeight: '800', color: ink, marginVertical: 14 }, card: { backgroundColor: 'white', borderWidth: 1, borderColor: line, borderRadius: 17, padding: 15, marginBottom: 10 }, between: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', justifyContent: 'space-between' }, courseTag: { fontSize: 11, letterSpacing: 0.55, color: blue, fontWeight: '800', marginBottom: 5 }, cardTitle: { color: ink, fontWeight: '800', fontSize: 16, letterSpacing: -0.2, marginBottom: 3 }, pill: { overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99, fontSize: 10, fontWeight: '800' }, pillGreen: { color: '#2D7548', backgroundColor: '#E4F2E8' }, pillAmber: { color: '#976000', backgroundColor: '#FFF1D5' }, pillRed: { color: '#A83D32', backgroundColor: '#FCE9E6' }, pillBlue: { color: blue, backgroundColor: '#E8EEF5' }, intro: { marginTop: 8, marginBottom: 19 }, pageTitle: { color: ink, fontSize: 30, fontWeight: '900', letterSpacing: -1, marginBottom: 5 }, hiddenTitle: { display: 'none' }, infoBox: { backgroundColor: '#E8EEF5', borderRadius: 17, padding: 15, flexDirection: 'row', gap: 11, alignItems: 'flex-start', marginBottom: 18 }, infoIcon: { color: blue, fontSize: 22, fontWeight: '800' }, infoTitle: { color: ink, fontWeight: '800', marginBottom: 3 }, attendanceAction: { marginTop: 15, borderTopWidth: 1, borderTopColor: line, paddingTop: 13, flexDirection: 'row', alignItems: 'center', gap: 10 }, smallLabel: { color: muted, fontSize: 10, fontWeight: '800', letterSpacing: 1, marginBottom: 3 }, button: { backgroundColor: blue, borderRadius: 15, paddingVertical: 12, paddingHorizontal: 17, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', shadowColor: '#173856', shadowOpacity: 0.20, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 4 }, buttonText: { color: 'white', fontWeight: '800', fontSize: 13 }, disabled: { opacity: 0.5 }, successText: { color: '#2D7548', fontWeight: '800', fontSize: 14, marginBottom: 2 }, link: { color: blue, fontWeight: '800', fontSize: 13, marginTop: 11 }, checkbox: { width: 25, height: 25, borderWidth: 1.5, borderColor: '#C9D1D9', borderRadius: 8, alignItems: 'center', justifyContent: 'center' }, checkboxOn: { backgroundColor: blue, borderColor: blue }, checkMark: { color: 'white', fontWeight: '900' }, cardDone: { opacity: 0.65 }, strike: { textDecorationLine: 'line-through', color: muted }, noteActions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 3 }, channelRow: { gap: 8, paddingBottom: 15 }, channel: { backgroundColor: 'white', borderWidth: 1, borderColor: line, paddingHorizontal: 13, paddingVertical: 9, borderRadius: 99 }, channelOn: { backgroundColor: blue, borderColor: blue }, channelText: { color: ink, fontWeight: '700', fontSize: 13 }, channelTextOn: { color: 'white' }, messageText: { color: ink, fontSize: 15, lineHeight: 22, marginTop: 10 }, composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 8 }, input: { flex: 1, minHeight: 45, maxHeight: 110, backgroundColor: 'white', borderColor: line, borderWidth: 1, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 11, color: ink }, sendButton: { backgroundColor: blue, borderRadius: 16, paddingHorizontal: 18, paddingVertical: 13, borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', shadowColor: '#173856', shadowOpacity: 0.18, shadowRadius: 7, shadowOffset: { width: 0, height: 3 }, elevation: 3 }, folderTile: { backgroundColor: 'white', borderWidth: 1, borderRadius: 22, padding: 16, marginBottom: 13, overflow: 'hidden', shadowColor: '#40566B', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2 }, folderTab: { position: 'absolute', width: 55, height: 10, top: -1, left: 19, borderBottomLeftRadius: 8, borderBottomRightRadius: 8 }, folderTileTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14 }, folderGraphic: { width: 60, height: 47, borderRadius: 13, alignItems: 'center', justifyContent: 'center', shadowColor: '#334', shadowOpacity: 0.18, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } }, folderGlyph: { color: 'rgba(255,255,255,0.9)', fontSize: 34, fontWeight: '900', lineHeight: 39 }, folderCount: { minWidth: 50, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 }, folderCountText: { fontSize: 16, fontWeight: '900' }, folderCountLabel: { fontSize: 8, fontWeight: '900', letterSpacing: 0.7 }, folderTitle: { color: ink, fontSize: 17, fontWeight: '800', letterSpacing: -0.35, marginBottom: 13 }, folderTileFooter: { borderTopWidth: 1, borderTopColor: 'rgba(30,50,70,0.08)', paddingTop: 11, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, folderOpenText: { fontSize: 9, fontWeight: '900', letterSpacing: 1.1 }, folderArrow: { fontSize: 17, fontWeight: '800' }, glassNavShadow: { position: 'absolute', left: 16, right: 16, bottom: 10, borderRadius: 28, shadowColor: '#6A7784', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.20, shadowRadius: 18, elevation: 16, zIndex: 20 }, glassNav: { height: 82, borderRadius: 42, borderWidth: 1, borderColor: 'rgba(255,255,255,0.72)', backgroundColor: 'rgba(255,255,255,0.14)', overflow: 'hidden', flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', paddingHorizontal: 5, paddingVertical: 7 }, glassHighlight: { position: 'absolute', left: 22, right: 22, top: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.92)' }, glassRefraction: { position: 'absolute', left: -25, top: -44, width: 210, height: 110, borderRadius: 75, backgroundColor: 'rgba(255,255,255,0.13)', transform: [{ rotate: '-12deg' }] }, navItem: { alignItems: 'center', justifyContent: 'center', width: '19%', height: 56, borderRadius: 21 }, navItemOn: { backgroundColor: 'rgba(255,255,255,0.34)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.72)', shadowColor: '#71808D', shadowOpacity: 0.13, shadowRadius: 7, shadowOffset: { width: 0, height: 2 }, elevation: 3 }, navIconWrap: { width: 42, height: 31, borderRadius: 16, alignItems: 'center', justifyContent: 'center' }, navIconWrapOn: { backgroundColor: 'transparent' }, navIcon: { color: '#596571', fontSize: 23, fontWeight: '500' }, navIconOn: { color: '#1C2630', fontSize: 26 }, navLabel: { color: '#586571', fontSize: 10, fontWeight: '600', marginTop: 2 }, navLabelOn: { color: '#1C2630', fontWeight: '800' }, joinWrap: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 32 }, joinEyebrow: { color: blue, fontSize: 11, fontWeight: '900', letterSpacing: 1.5, marginTop: 45, marginBottom: 10 }, joinTitle: { color: ink, fontSize: 41, lineHeight: 44, fontWeight: '900', letterSpacing: -1.8, maxWidth: 340 }, joinText: { color: muted, fontSize: 16, lineHeight: 24, marginTop: 12, marginBottom: 25, maxWidth: 330 }, joinCard: { backgroundColor: 'white', padding: 18, borderRadius: 20, borderWidth: 1, borderColor: line }, fieldLabel: { color: ink, fontWeight: '700', fontSize: 13, marginBottom: 7, marginTop: 4 }, formInput: { backgroundColor: paper, borderWidth: 1, borderColor: line, borderRadius: 12, height: 48, paddingHorizontal: 13, fontSize: 15, marginBottom: 13, color: ink }, roleRow: { flexDirection: 'row', gap: 6, marginBottom: 16 }, roleChoice: { flex: 1, paddingVertical: 10, paddingHorizontal: 3, borderRadius: 11, backgroundColor: paper, borderWidth: 1, borderColor: line, alignItems: 'center' }, roleChoiceOn: { backgroundColor: '#E8EEF5', borderColor: blue }, roleText: { color: muted, fontSize: 10, fontWeight: '700' }, roleTextOn: { color: blue }, joinButton: { height: 52, borderRadius: 16, backgroundColor: blue, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.20)', shadowColor: '#173856', shadowOpacity: 0.22, shadowRadius: 9, shadowOffset: { width: 0, height: 4 }, elevation: 4 }, joinButtonText: { color: 'white', fontSize: 15, fontWeight: '800', letterSpacing: 0.15 }, demoHint: { color: muted, fontSize: 11, textAlign: 'center', marginTop: 12 }, joinFoot: { color: muted, textAlign: 'center', fontSize: 12, marginTop: 20 }, modalShade: { flex: 1, backgroundColor: 'rgba(11,22,34,0.45)', justifyContent: 'flex-end' }, modalCard: { backgroundColor: 'white', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 22, paddingBottom: 32 }, modalActions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 }, cancelButton: { height: 50, paddingHorizontal: 18, borderRadius: 13, backgroundColor: paper, justifyContent: 'center' }, cancelText: { color: ink, fontWeight: '700' }
});





