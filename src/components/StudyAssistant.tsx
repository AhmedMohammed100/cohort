import React, { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { BlurTargetView } from 'expo-blur';
import { ArrowUp, Paperclip, Sparkles, X } from 'lucide-react-native';
import { GlassSurface, GlassFinish, raisedGlass } from './GlassSurface';
import { C, dayName, localDateKey } from '../constants';
import { supabase } from '../lib/supabase';
import type { AssistantFile } from '../lib/assistantFiles';
import { createAssistantDocument } from '../lib/assistantDocuments';
import type { AcademicEvent, Assignment, Role, Slot } from '../types';

type Mode = 'explain' | 'summarize' | 'practice' | 'image';
type Turn = { id: string; role: 'user' | 'assistant'; text: string; image?: AssistantFile; error?: boolean };
type Props = {
  visible: boolean; onClose: () => void; courseKey: string | null; cohortId: string; role: Role;
  slots: Slot[]; assignments: Assignment[]; academicEvents: AcademicEvent[];
  onSave: (file: AssistantFile, course: string) => Promise<void>;
  onShare: (file: AssistantFile, channel: string, body: string) => Promise<void>;
};
const modes: Mode[] = ['explain', 'summarize', 'practice', 'image'];
const channels = ['announcements', ...Object.keys(C), 'general-chat', 'exam-prep', 'assignments'];
const mimeByExtension: Record<string, string> = {
  pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
};
function clean(text: string) {
  return text.replace(/```[\w-]*\n?/g, '').replace(/```/g, '').replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1').replace(/__(.*?)__/g, '$1').replace(/`([^`\n]+)`/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '• ').replace(/\n{3,}/g, '\n\n').trim();
}
export function StudyAssistant({ visible, onClose, courseKey, cohortId, role, slots, assignments, academicEvents, onSave, onShare }: Props) {
  const blurTarget = useRef<React.ElementRef<typeof View> | null>(null);
  const [mode, setMode] = useState<Mode>('explain');
  const [draft, setDraft] = useState('');
  const [sourceText, setSourceText] = useState('');
  const [attachment, setAttachment] = useState<{ name: string; mimeType: string; base64: string } | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState<{ file: AssistantFile; text: string } | null>(null);
  const [destination, setDestination] = useState<'course' | 'chat'>('course');
  const [target, setTarget] = useState('DIT111');
  const [saving, setSaving] = useState(false);

  const pick = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: Object.values(mimeByExtension), copyToCacheDirectory: true });
      if (result.canceled) return;
      const asset = result.assets[0];
      const mimeType = mimeByExtension[asset.name.split('.').pop()?.toLowerCase() || ''] || asset.mimeType;
      if (!mimeType || !Object.values(mimeByExtension).includes(mimeType)) throw new Error('Choose a PDF, Word document, text file or image.');
      if (asset.size && asset.size > 4 * 1024 * 1024) throw new Error('Choose a file smaller than 4 MB.');
      const file = new File(asset.uri);
      if ((file.size ?? 0) > 4 * 1024 * 1024) throw new Error('Choose a file smaller than 4 MB.');
      setAttachment({ name: asset.name, mimeType, base64: await file.base64() });
    } catch (error: any) { Alert.alert('Could not attach file', error?.message || 'Try again.'); }
  };
  const ask = async () => {
    const question = draft.trim();
    if (!question || busy || !supabase) return;
    if (mode === 'summarize' && !sourceText.trim() && !attachment) { Alert.alert('Add material', 'Attach a file or paste text to summarize.'); return; }
    if (mode === 'image' && attachment) { Alert.alert('Text description only', 'Remove the attachment before generating an image.'); return; }
    const prior = turns.filter(t => !t.error).map(({ role, text }) => ({ role, text }));
    setTurns(t => [...t, { id: String(Date.now()), role: 'user', text: question + (attachment ? '\nAttached: ' + attachment.name : '') }]);
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('study-assistant', { body: {
        cohortId, courseKey, courseName: courseKey ? C[courseKey as keyof typeof C] : '', mode, question, sourceText: mode === 'image' ? '' : sourceText, attachment,
        history: prior, context: {
          today: localDateKey(new Date()), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          slots: slots.map(s => ({ day: dayName(s.day), start: s.start, end: s.end, course: s.course, title: s.title, room: s.room, status: s.status })),
          tasks: assignments.map(({ course, title, due, done }) => ({ course, title, due, done })),
          academicEvents: academicEvents.map(({ title, event_date, description }) => ({ title, date: event_date, description })),
        },
      } });
      if (error) {
        const details = error.context?.clone ? await error.context.clone().json().catch(() => null) : null;
        throw new Error(details?.error || error.message);
      }
      if (!data?.answer && !data?.image) throw new Error('The assistant returned no content.');
      setTurns(t => [...t, { id: String(Date.now()) + '-answer', role: 'assistant', text: clean(data.answer || 'Generated image'), image: data.image }]);
      setDraft(''); setAttachment(null); setSourceText('');
    } catch (error: any) {
      setTurns(t => [...t, { id: String(Date.now()) + '-error', role: 'assistant', text: error?.message || 'Could not reach the assistant.', error: true }]);
    } finally { setBusy(false); }
  };
  const prepare = (file: AssistantFile, text: string) => {
    setAction({ file, text }); setDestination('course'); setTarget(courseKey || Object.keys(C)[0]);
  };
  const publish = () => {
    if (!action || saving) return;
    const label = destination === 'course' ? target + ' course folder' : '#' + target;
    Alert.alert(destination === 'course' ? 'Add to course folder?' : 'Share to class chat?', 'This file will be visible to your cohort in ' + label + '.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Confirm', onPress: () => {
        setSaving(true);
        void (destination === 'course' ? onSave(action.file, target) : onShare(action.file, target, 'Shared study material'))
          .then(() => { setAction(null); Alert.alert('Shared', 'File added to ' + label + '.'); })
          .catch((e: any) => Alert.alert('Could not share', e?.message || 'Try again.'))
          .finally(() => setSaving(false));
      } },
    ]);
  };
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
    <KeyboardAvoidingView style={s.page} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={s.row}><Sparkles size={23} color="#465F86" /><Text style={s.title}>Study assistant</Text><Pressable accessibilityLabel="Close assistant" onPress={onClose} style={[s.chip, raisedGlass]}><X size={19} color="#35475B" /></Pressable></View>
      <Text style={s.muted}>{courseKey ? courseKey + ' · ' + C[courseKey as keyof typeof C] : 'Courses, timetable and class tasks'}</Text>
      <View style={s.row}>{modes.map(m => <Pressable key={m} onPress={() => setMode(m)} style={[s.chip, raisedGlass, mode === m && s.active]}><GlassFinish /><Text style={[s.label, mode === m && s.white]}>{m[0].toUpperCase() + m.slice(1)}</Text></Pressable>)}</View>
      <BlurTargetView ref={blurTarget} style={{ flex: 1 }}><ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 12, paddingVertical: 12 }} keyboardShouldPersistTaps="handled">
        {turns.length === 0 && <Text style={s.muted}>Ask about a topic, your weekly timetable or tasks. Attach a document or image for analysis, or choose Image to generate one. Verify important answers with your course materials.</Text>}
        {turns.map(t => <View key={t.id} style={[s.bubble, t.role === 'user' && s.user]}>
          <Text style={[s.text, t.role === 'user' && s.white]}>{t.text}</Text>
          {t.image && <Image source={{ uri: 'data:' + t.image.mimeType + ';base64,' + t.image.base64 }} style={{ width: '100%', height: 220 }} resizeMode="contain" />}
          {t.role === 'assistant' && !t.error && <View style={s.row}>
            {!t.image && (['docx', 'pdf'] as const).map(format => <Pressable key={format} style={[s.chip, raisedGlass]} onPress={() => prepare(createAssistantDocument(t.text, format), t.text)}><Text style={s.label}>{format === 'docx' ? 'Word' : 'PDF'}</Text></Pressable>)}
            {t.image && <Pressable style={[s.chip, raisedGlass]} onPress={() => prepare(t.image!, t.text)}><Text style={s.label}>Save / share image</Text></Pressable>}
          </View>}
        </View>)}
        {busy && <ActivityIndicator />}
      </ScrollView></BlurTargetView>
      {action ? <View style={s.panel}>
        <Text style={s.label}>{action.file.name}</Text>
        <View style={s.row}>{(['course', 'chat'] as const).map(d => <Pressable key={d} style={[s.chip, raisedGlass, destination === d && s.active]} onPress={() => { setDestination(d); setTarget(d === 'course' ? courseKey || Object.keys(C)[0] : 'general-chat'); }}><Text style={[s.label, destination === d && s.white]}>{d === 'course' ? 'Course folder' : 'Group chat'}</Text></Pressable>)}</View>
        <ScrollView style={{ maxHeight: 105 }} contentContainerStyle={{ gap: 5 }} keyboardShouldPersistTaps="handled">
          {(destination === 'course' ? Object.keys(C) : channels.filter(c => c !== 'announcements' || role !== 'Student')).map(c => <Pressable key={c} onPress={() => setTarget(c)} style={[s.chip, raisedGlass, target === c && s.active]}><Text style={[s.label, target === c && s.white]}>{c}</Text></Pressable>)}
        </ScrollView>
        <View style={s.row}><Pressable style={[s.chip, raisedGlass]} onPress={() => setAction(null)}><Text style={s.label}>Cancel</Text></Pressable><Pressable style={[s.chip, raisedGlass, s.active]} disabled={saving} onPress={publish}><Text style={s.white}>{saving ? 'Saving…' : 'Continue'}</Text></Pressable></View>
      </View> : <View style={s.panel}>
        {attachment && <Pressable onPress={() => setAttachment(null)} style={[s.chip, raisedGlass]}><GlassFinish /><Text style={s.label}>{attachment.name} · Remove</Text></Pressable>}
        {mode === 'summarize' && <TextInput multiline maxLength={12000} value={sourceText} onChangeText={setSourceText} placeholder="Or paste material to summarize" style={s.input} />}
        <GlassSurface blurTarget={blurTarget} style={s.composer}>
          <Pressable accessibilityLabel="Attach file" disabled={mode === 'image'} onPress={() => void pick()} style={s.round}><Paperclip size={20} color="#35475B" /></Pressable>
          <TextInput multiline maxLength={2000} value={draft} onChangeText={setDraft} placeholder={mode === 'image' ? 'Describe an image…' : 'Ask the assistant…'} style={s.composerInput} />
          <Pressable accessibilityLabel={mode === 'image' ? 'Generate image' : 'Ask assistant'} disabled={busy || !draft.trim() || !supabase} style={[s.send, (busy || !draft.trim()) && { opacity: 0.55 }]} onPress={() => void ask()}><ArrowUp size={21} color="white" /></Pressable>
        </GlassSurface>
        <Text style={s.muted}>{mode === 'image' ? 'Image descriptions go to Cloudflare Workers AI.' : 'Questions, files and class context go to Gemini.'} Sharing requires confirmation.</Text>
      </View>}
    </KeyboardAvoidingView>
  </Modal>;
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F5F6F8', padding: 18, paddingTop: Platform.OS === 'android' ? 42 : 55, gap: 9 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  title: { flex: 1, fontSize: 23, fontWeight: '800', color: '#253444' },
  muted: { fontSize: 11, lineHeight: 16, color: '#617182' },
  chip: { borderRadius: 18, borderWidth: 1, borderColor: '#DCE3EB', backgroundColor: 'white', paddingHorizontal: 12, paddingVertical: 8 },
  active: { backgroundColor: 'rgba(165,195,227,0.72)', borderColor: '#F5FAFF' },
  label: { color: '#35475B', fontWeight: '700', fontSize: 12 },
  white: { color: '#253F5C', fontWeight: '800' },
  bubble: { backgroundColor: 'white', padding: 13, borderRadius: 16, gap: 10, maxWidth: '96%', alignSelf: 'flex-start' },
  user: { backgroundColor: '#465F86', alignSelf: 'flex-end' },
  text: { color: '#253444', fontSize: 14, lineHeight: 21 },
  raisedPanel: { borderRadius: 18, backgroundColor: 'rgba(231,241,253,0.8)', shadowColor: '#45688c', shadowOpacity: 0.22, shadowRadius: 9, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  panel: { gap: 8, paddingBottom: 12 },
  input: { backgroundColor: 'white', borderRadius: 13, borderWidth: 1, borderColor: '#DCE3EB', padding: 12, minHeight: 44, maxHeight: 100, color: '#253444' },
  composer: { flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingHorizontal: 9, gap: 8 },
  composerInput: { flex: 1, minWidth: 0, minHeight: 42, maxHeight: 88, color: '#253444', fontSize: 14, paddingHorizontal: 8, paddingVertical: 9 },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.78)' },
  send: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#465F86', alignItems: 'center', justifyContent: 'center' },
});
