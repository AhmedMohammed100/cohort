import React, { useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { BookOpenText, Lightbulb, Sparkles, X } from 'lucide-react-native';
import { supabase } from '../lib/supabase';

type Mode = 'explain' | 'summarize' | 'practice';
type Turn = { id: string; role: 'user' | 'assistant'; text: string; source?: string };
type Props = { courseKey: string; courseName: string; cohortId: string };
const modes: { key: Mode; label: string; icon: typeof Lightbulb; placeholder: string }[] = [
  { key: 'explain', label: 'Explain', icon: Lightbulb, placeholder: 'What topic or question should I explain?' },
  { key: 'summarize', label: 'Summarize', icon: BookOpenText, placeholder: 'What should I summarize from the material below?' },
  { key: 'practice', label: 'Practice', icon: Sparkles, placeholder: 'Which topic should I make practice questions about?' },
];

function cleanAssistantFormatting(value: string) {
  return value
    .replace(/```[\w-]*\n?/g, '')
    .replace(/```/g, '')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*_]{3,}\s*$/gm, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function StudyAssistant({ courseKey, courseName, cohortId }: Props) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>('explain');
  const [draft, setDraft] = useState('');
  const [sourceText, setSourceText] = useState('');
  const [busy, setBusy] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);

  const ask = async () => {
    const question = draft.trim();
    if (!question || busy) return;
    if (!supabase) { Alert.alert('Study assistant setup needed', 'The Supabase project must be configured before the study assistant can connect.'); return; }
    const userTurn: Turn = { id: String(Date.now()), role: 'user', text: question };
    setTurns(current => [...current, userTurn]);
    setDraft('');
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('study-assistant', {
        body: { courseKey, courseName, cohortId, mode, question, sourceText: sourceText.trim() },
      });
      if (error) throw error;
      if (typeof data?.answer !== 'string' || !data.answer.trim()) throw new Error('The assistant returned an empty answer. Try again.');
      setTurns(current => [...current, { id: String(Date.now()) + '-answer', role: 'assistant', text: cleanAssistantFormatting(data.answer), source: data.sourceLabel }]);
    } catch (error: any) {
      let message = error?.message || 'Could not reach the study assistant. Check your connection and try again.';
      const response = error?.context;
      if (response && typeof response.clone === 'function' && typeof response.status === 'number') {
        const details = await response.clone().json().catch(() => null);
        if (typeof details?.error === 'string') message = details.error;
        else message = `${message} (HTTP ${response.status})`;
      }
      setTurns(current => [...current, { id: String(Date.now()) + '-error', role: 'assistant', text: message }]);
    } finally { setBusy(false); }
  };

  return <>
    <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={styles.launch}>
      <View style={styles.launchIcon}><Sparkles size={19} color="#60499A" strokeWidth={2.1} /></View>
      <View style={{ flex: 1 }}><Text style={styles.launchTitle}>Study assistant</Text><Text style={styles.launchSub}>Explain topics, summarize text, or make practice questions</Text></View>
      <Text style={styles.launchArrow}>›</Text>
    </Pressable>
    <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
      <View style={styles.page}>
        <View style={styles.header}>
          <View style={styles.headerIcon}><Sparkles size={21} color="#60499A" /></View>
          <View style={{ flex: 1 }}><Text style={styles.eyebrow}>AI STUDY SUPPORT · {courseKey}</Text><Text style={styles.title}>Study assistant</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close study assistant" hitSlop={8} onPress={() => setOpen(false)} style={styles.close}><X size={20} color="#253444" /></Pressable>
        </View>
        <Text style={styles.course}>{courseName}</Text>
        <View style={styles.modeRow}>{modes.map(item => { const Icon = item.icon; const active = mode === item.key; return <Pressable key={item.key} accessibilityRole="button" accessibilityLabel={item.label + " mode"} accessibilityState={{ selected: active }} onPress={() => setMode(item.key)} style={[styles.mode, active && styles.modeActive]}><Icon size={15} color={active ? 'white' : '#53677A'} /><Text style={[styles.modeText, active && styles.modeTextActive]}>{item.label}</Text></Pressable>; })}</View>
        <ScrollView style={styles.transcript} contentContainerStyle={styles.transcriptContent} keyboardShouldPersistTaps="handled">
          {turns.length === 0 && <View style={styles.welcome}><Sparkles size={24} color="#60499A" /><Text style={styles.welcomeTitle}>Let’s study this course</Text><Text style={styles.body}>Ask for a clear explanation, paste class material to summarize, or request practice questions. AI responses can be wrong, so verify them with your lecturer and course materials.</Text></View>}
          {turns.map(turn => <View key={turn.id} style={[styles.bubble, turn.role === 'user' ? styles.userBubble : styles.assistantBubble]}><Text style={[styles.bubbleText, turn.role === 'user' && styles.userBubbleText]}>{turn.text}</Text>{turn.role === 'assistant' && Boolean(turn.source) && <Text style={styles.source}>{turn.source}</Text>}</View>)}
          {busy && <View style={[styles.bubble, styles.assistantBubble, styles.loading]}><ActivityIndicator size="small" color="#60499A" /><Text style={styles.body}>Thinking…</Text></View>}
        </ScrollView>
        <View style={styles.composer}>
          <TextInput value={draft} onChangeText={setDraft} placeholder={modes.find(item => item.key === mode)?.placeholder} placeholderTextColor="#8592A0" multiline maxLength={2000} style={styles.questionInput} />
          <TextInput value={sourceText} onChangeText={setSourceText} placeholder="Paste course text here (optional; up to 12,000 characters)" placeholderTextColor="#8592A0" multiline maxLength={12000} style={styles.contextInput} />
          <Pressable accessibilityRole="button" accessibilityLabel="Ask the study assistant" disabled={busy || !draft.trim()} onPress={() => void ask()} style={[styles.askButton, (busy || !draft.trim()) && { opacity: 0.55 }]}><Sparkles size={17} color="white" /><Text style={styles.askText}>{busy ? 'Please wait…' : 'Ask assistant'}</Text></Pressable>
          <Text style={styles.disclaimer}>Your question and pasted text are sent to the configured AI provider for processing. Cohort Hub does not save assistant chats.</Text>
        </View>
      </View>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  launch: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: '#F1ECFB', borderWidth: 1, borderColor: '#DED3F3', borderRadius: 18, padding: 13, marginBottom: 15 },
  launchIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center' },
  launchTitle: { color: '#253444', fontSize: 14, fontWeight: '800' }, launchSub: { color: '#667789', fontSize: 10, lineHeight: 14, marginTop: 3 }, launchArrow: { color: '#60499A', fontSize: 26, fontWeight: '500' },
  page: { flex: 1, backgroundColor: '#F7F8FA', paddingHorizontal: 18, paddingTop: 18, paddingBottom: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 3 }, headerIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#EEE7F9', alignItems: 'center', justifyContent: 'center' },
  eyebrow: { color: '#7B68A0', fontSize: 9, fontWeight: '900', letterSpacing: 1 }, title: { color: '#253444', fontSize: 21, fontWeight: '900', marginTop: 2 }, close: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'white', borderWidth: 1, borderColor: '#E2E6EA', alignItems: 'center', justifyContent: 'center' },
  course: { color: '#697887', fontSize: 12, fontWeight: '700', marginTop: 9, marginBottom: 13 }, modeRow: { flexDirection: 'row', gap: 7, marginBottom: 12 }, mode: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'white', borderWidth: 1, borderColor: '#E0E5EA', borderRadius: 99, paddingHorizontal: 11, paddingVertical: 8 }, modeActive: { backgroundColor: '#60499A', borderColor: '#60499A' }, modeText: { color: '#53677A', fontSize: 11, fontWeight: '800' }, modeTextActive: { color: 'white' },
  transcript: { flex: 1 }, transcriptContent: { gap: 10, paddingVertical: 7 }, welcome: { backgroundColor: 'white', borderRadius: 18, borderWidth: 1, borderColor: '#E6E9ED', padding: 17, gap: 8, marginTop: 6 }, welcomeTitle: { color: '#253444', fontSize: 16, fontWeight: '900' }, body: { color: '#647485', fontSize: 12, lineHeight: 18 }, bubble: { maxWidth: '92%', borderRadius: 17, padding: 12 }, userBubble: { alignSelf: 'flex-end', backgroundColor: '#31577D', borderBottomRightRadius: 5 }, assistantBubble: { alignSelf: 'flex-start', backgroundColor: 'white', borderWidth: 1, borderColor: '#E3E7EC', borderBottomLeftRadius: 5 }, bubbleText: { color: '#293847', fontSize: 13, lineHeight: 20 }, userBubbleText: { color: 'white' }, source: { color: '#7B68A0', fontSize: 10, fontWeight: '800', marginTop: 8 }, loading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  composer: { gap: 8, paddingTop: 10 }, questionInput: { minHeight: 48, maxHeight: 96, backgroundColor: 'white', borderWidth: 1, borderColor: '#DCE2E8', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 11, color: '#253444', fontSize: 13 }, contextInput: { minHeight: 55, maxHeight: 100, backgroundColor: 'white', borderWidth: 1, borderColor: '#DCE2E8', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, color: '#253444', fontSize: 12 }, askButton: { height: 46, backgroundColor: '#60499A', borderRadius: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 7 }, askText: { color: 'white', fontSize: 13, fontWeight: '800' }, disclaimer: { color: '#7B8793', fontSize: 9, textAlign: 'center', lineHeight: 13, marginHorizontal: 10 },
});
