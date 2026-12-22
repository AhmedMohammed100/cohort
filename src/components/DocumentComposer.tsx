import React, { useEffect, useState } from 'react';
import { Alert, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Bold, Italic, Underline, X } from 'lucide-react-native';
import { C } from '../constants';
import { createFormattedDocument, defaultTextFormat, type TextFormat, type TextRun } from '../lib/assistantDocuments';
import type { AssistantFile } from '../lib/assistantFiles';

type Props = {
  visible: boolean; userId: string; course: string | null; canAnnounce: boolean; onClose: () => void;
  onSave: (file: AssistantFile, course: string) => Promise<void>;
  onShare: (file: AssistantFile, channel: string, body: string) => Promise<void>;
};
const channels = ['announcements', ...Object.keys(C), 'general-chat', 'exam-prep', 'assignments'];
const fonts: TextFormat['font'][] = ['Arial', 'Georgia', 'Courier New'];
const visual = (f: TextFormat) => ({
  fontFamily: f.font === 'Arial' ? (Platform.OS === 'ios' ? 'Arial' : 'sans-serif') :
    f.font === 'Georgia' ? (Platform.OS === 'ios' ? 'Georgia' : 'serif') : (Platform.OS === 'ios' ? 'Courier New' : 'monospace'),
  fontSize: f.heading ? [12, 24, 18, 14][f.heading] : f.size,
  fontWeight: (f.bold || !!f.heading ? '700' : '400') as '700' | '400',
  fontStyle: (f.italic ? 'italic' : 'normal') as 'italic' | 'normal',
  textDecorationLine: (f.underline ? 'underline' : 'none') as 'underline' | 'none',
});
function merge(chars: { char: string; format: TextFormat }[]): TextRun[] {
  const runs: TextRun[] = [];
  for (const item of chars) {
    const last = runs[runs.length - 1];
    if (last && JSON.stringify(last.format) === JSON.stringify(item.format)) last.text += item.char;
    else runs.push({ text: item.char, format: item.format });
  }
  return runs;
}
type Char = { char: string; format: TextFormat };
export function DocumentComposer({ visible, userId, course, canAnnounce, onClose, onSave, onShare }: Props) {
  const [chars, setChars] = useState<Char[]>([]);
  const [format, setFormat] = useState<TextFormat>(defaultTextFormat);
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [title, setTitle] = useState('');
  const [preview, setPreview] = useState(false);
  const [kind, setKind] = useState<'docx' | 'pdf'>('docx');
  const [destination, setDestination] = useState<'course' | 'chat'>('course');
  const [target, setTarget] = useState('DIT111');
  const [publishing, setPublishing] = useState(false);
  const [ready, setReady] = useState(false);
  const key = 'document-draft:' + userId;
  const close = () => {
    Keyboard.dismiss();
    if (ready) void AsyncStorage.setItem(key, JSON.stringify({ title, chars })).catch(() => {});
    onClose();
  };
  useEffect(() => {
    if (!visible) return;
    let active = true;
    setReady(false); setPreview(false); setSelection({ start: 0, end: 0 });
    setDestination('course'); setTarget(course || Object.keys(C)[0]);
    void AsyncStorage.getItem(key).then(raw => {
      if (!active) return;
      const draft = raw ? JSON.parse(raw) : null;
      setTitle(draft?.title || ''); setChars(Array.isArray(draft?.chars) ? draft.chars : []);
      setFormat(defaultTextFormat);
    }).catch(() => {}).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [visible, key, course]);
  useEffect(() => {
    if (!visible || !ready) return;
    const timer = setTimeout(() => { void AsyncStorage.setItem(key, JSON.stringify({ title, chars })).catch(() => {}); }, 400);
    return () => clearTimeout(timer);
  }, [visible, ready, key, title, chars]);
  const text = chars.map(c => c.char).join('');
  const changeText = (next: string) => {
    let start = 0, end = 0;
    while (start < text.length && start < next.length && text[start] === next[start]) start++;
    while (end < text.length - start && end < next.length - start && text[text.length - 1 - end] === next[next.length - 1 - end]) end++;
    setChars([...chars.slice(0, start), ...next.slice(start, next.length - end).split('').map(char => ({ char, format: { ...format } })), ...chars.slice(text.length - end)]);
  };
  const apply = (patch: Partial<TextFormat>) => {
    setFormat(f => ({ ...f, ...patch }));
    if (selection.start !== selection.end) setChars(current => current.map((c, i) => i >= selection.start && i < selection.end ? { ...c, format: { ...c.format, ...patch } } : c));
  };
  const send = () => {
    if (!title.trim() || !text.trim() || publishing) return;
    Alert.alert('Share document?', 'This creates a new ' + kind.toUpperCase() + ' file visible to the selected ' + (destination === 'course' ? 'course folder.' : 'channel.'), [
      { text: 'Cancel', style: 'cancel' }, { text: 'Share', onPress: () => { void (async () => {
        setPublishing(true);
        try {
          const file = createFormattedDocument(merge(chars), title, kind);
          if (destination === 'course') await onSave(file, target);
          else await onShare(file, target, title.trim());
          await AsyncStorage.removeItem(key);
          setChars([]); setTitle(''); setPreview(false); onClose();
          Alert.alert('Document shared', 'Your document has been added.');
        } catch (e: any) { Alert.alert('Could not share', e?.message || 'Try again.'); }
        finally { setPublishing(false); }
      })(); } },
    ]);
  };
  const tool = (label: string, patch: Partial<TextFormat>, active = false, Icon?: typeof Bold) =>
    <Pressable key={label} onPress={() => apply(patch)} style={[s.tool, active && s.active]} accessibilityLabel={label}>
      {Icon ? <Icon size={17} color={active ? 'white' : '#354b63'} /> : <Text style={[s.label, active && s.white]}>{label}</Text>}
    </Pressable>;
  return <Modal visible={visible} animationType="slide" onRequestClose={close}>
    <KeyboardAvoidingView style={s.page} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={s.row}><Text style={s.title}>Compose document</Text><Pressable accessibilityLabel="Close composer" style={s.tool} onPress={close}><X size={20} color="#354b63" /></Pressable></View>
      <Text style={s.hint}>Select text to format it, or choose a style before typing. Tap Preview styles to see formatting. Drafts stay on this device.</Text>
      <TextInput value={title} onChangeText={setTitle} placeholder="Document title" maxLength={100} style={s.titleInput} />
      <View style={s.tools}>
        {tool('Bold', { bold: !format.bold }, format.bold, Bold)}
        {tool('Italic', { italic: !format.italic }, format.italic, Italic)}
        {tool('Underline', { underline: !format.underline }, format.underline, Underline)}
        {tool('A−', { size: Math.max(8, format.size - 2), heading: 0 })}
        {tool('A+', { size: Math.min(36, format.size + 2), heading: 0 })}
      </View>
      <View style={s.tools}>{fonts.map(font => tool(font, { font }, format.font === font))}</View>
      <View style={s.tools}>{[0, 1, 2, 3].map(heading => tool(heading ? 'H' + heading : 'Body', { heading }, format.heading === heading))}</View>
      {preview ? <ScrollView style={s.editor} keyboardShouldPersistTaps="handled"><Text>{merge(chars).map((run, i) => <Text key={i} style={visual(run.format)}>{run.text}</Text>)}</Text></ScrollView> :
        <TextInput multiline value={text} onChangeText={changeText} onSelectionChange={e => setSelection(e.nativeEvent.selection)}
          placeholder="Write your document here…" maxLength={20000} style={[s.editor, visual(defaultTextFormat)]} textAlignVertical="top" />}
      <View style={s.tools}>
        <Pressable style={s.tool} onPress={() => setPreview(p => !p)}><Text style={s.label}>{preview ? 'Edit' : 'Preview styles'}</Text></Pressable>
        {(['docx', 'pdf'] as const).map(f => <Pressable key={f} style={[s.tool, kind === f && s.active]} onPress={() => setKind(f)}><Text style={[s.label, kind === f && s.white]}>{f === 'docx' ? 'Word' : 'PDF'}</Text></Pressable>)}
      </View>
      <View style={s.tools}>{(['course', 'chat'] as const).map(d => <Pressable key={d} style={[s.tool, destination === d && s.active]} onPress={() => { setDestination(d); setTarget(d === 'course' ? course || Object.keys(C)[0] : 'general-chat'); }}><Text style={[s.label, destination === d && s.white]}>{d === 'course' ? 'Notes folder' : 'Group chat'}</Text></Pressable>)}</View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tools}>
        {(destination === 'course' ? Object.keys(C) : channels.filter(c => c !== 'announcements' || canAnnounce)).map(c => <Pressable key={c} style={[s.tool, target === c && s.active]} onPress={() => setTarget(c)}><Text style={[s.label, target === c && s.white]}>{c}</Text></Pressable>)}
      </ScrollView>
      <Pressable disabled={!ready || publishing || !title.trim() || !text.trim()} style={[s.publish, (!title.trim() || !text.trim()) && { opacity: 0.55 }]} onPress={send}><Text style={s.white}>{publishing ? 'Sharing…' : 'Share document'}</Text></Pressable>
    </KeyboardAvoidingView>
  </Modal>;
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#eef3f8', padding: 15, paddingTop: Platform.OS === 'ios' ? 55 : 40, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, color: '#253444', fontSize: 22, fontWeight: '800' },
  hint: { color: '#52677a', fontSize: 12 },
  titleInput: { padding: 10, backgroundColor: 'white', borderRadius: 12, color: '#253444', fontSize: 16 },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' },
  tool: { minHeight: 34, paddingHorizontal: 10, borderRadius: 12, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center' },
  active: { backgroundColor: '#31577D' },
  label: { color: '#354b63', fontWeight: '700', fontSize: 12 },
  white: { color: 'white', fontWeight: '700' },
  editor: { flex: 1, minHeight: 90, backgroundColor: 'white', borderRadius: 14, padding: 12, color: '#253444' },
  publish: { backgroundColor: '#31577D', borderRadius: 15, alignItems: 'center', padding: 12 },
});
