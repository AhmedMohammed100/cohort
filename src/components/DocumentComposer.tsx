import React, { useEffect, useRef, useState } from 'react';
import { Alert, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { raisedGlass, GlassFinish } from './GlassSurface';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { C } from '../constants';
import { createFormattedDocument, defaultTextFormat, type TextFormat, type TextRun } from '../lib/assistantDocuments';
import type { AssistantFile } from '../lib/assistantFiles';

type Props = {
  visible: boolean; userId: string; course: string | null; canAnnounce: boolean; onClose: () => void;
  onSave: (file: AssistantFile, course: string) => Promise<void>;
  onShare: (file: AssistantFile, channel: string, body: string) => Promise<void>;
};
type Paragraph = { text: string; format: TextFormat };
const channels = ['announcements', ...Object.keys(C), 'general-chat', 'exam-prep', 'assignments'];
const textStyle = (f: TextFormat) => ({
  fontFamily: f.font === 'Arial' ? (Platform.OS === 'ios' ? 'Arial' : 'sans-serif') :
    f.font === 'Georgia' ? (Platform.OS === 'ios' ? 'Georgia' : 'serif') : (Platform.OS === 'ios' ? 'Courier New' : 'monospace'),
  fontSize: f.heading ? [12, 24, 18, 14][f.heading] : f.size,
  fontWeight: (f.bold || !!f.heading ? '700' : '400') as '700' | '400',
  fontStyle: (f.italic ? 'italic' : 'normal') as 'italic' | 'normal',
  textDecorationLine: (f.underline ? 'underline' : 'none') as 'underline' | 'none',
  color: '#253444',
});
const blank = (): Paragraph => ({ text: '', format: { ...defaultTextFormat } });
export function DocumentComposer({ visible, userId, course, canAnnounce, onClose, onSave, onShare }: Props) {
  const [paragraphs, setParagraphs] = useState<Paragraph[]>([blank()]);
  const [active, setActive] = useState(0);
  const [title, setTitle] = useState('');
  const [preview, setPreview] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState<'docx' | 'pdf'>('docx');
  const [destination, setDestination] = useState<'course' | 'chat'>('course');
  const [target, setTarget] = useState('');
  const key = 'document-draft:' + userId;
  const inputs = useRef<(React.ElementRef<typeof TextInput> | null)[]>([]);
  useEffect(() => {
    if (!visible) return;
    let live = true;
    setReady(false); setPreview(false); setActive(0); setDestination('course'); setTarget(course || Object.keys(C)[0]);
    void AsyncStorage.getItem(key).then(raw => {
      if (!live) return;
      const draft = raw ? JSON.parse(raw) : null;
      setTitle(draft?.title || '');
      if (Array.isArray(draft?.paragraphs) && draft.paragraphs.length) setParagraphs(draft.paragraphs);
      else if (Array.isArray(draft?.chars) && draft.chars.length) {
        const result: Paragraph[] = [];
        let current: Paragraph = { text: '', format: draft.chars[0].format || defaultTextFormat };
        for (const c of draft.chars) {
          if (c.char === '\n') { result.push(current); current = { text: '', format: c.format || defaultTextFormat }; }
          else current.text += c.char;
        }
        setParagraphs([...result, current]);
      } else setParagraphs([blank()]);
    }).catch(() => { if (live) { setTitle(''); setParagraphs([blank()]); } }).finally(() => { if (live) setReady(true); });
    return () => { live = false; };
  }, [visible, key, course]);
  useEffect(() => {
    if (!visible || !ready) return;
    const timer = setTimeout(() => { void AsyncStorage.setItem(key, JSON.stringify({ title, paragraphs })).catch(() => {}); }, 300);
    return () => clearTimeout(timer);
  }, [visible, ready, key, title, paragraphs]);
  const update = (patch: Partial<TextFormat>) => setParagraphs(old => old.map((p, i) => i === active ? { ...p, format: { ...p.format, ...patch } } : p));
  const current = paragraphs[active]?.format || defaultTextFormat;
  const runs = (): TextRun[] => paragraphs.map((p, i) => ({ text: p.text + (i < paragraphs.length - 1 ? '\n' : ''), format: p.format }));
  const close = () => {
    Keyboard.dismiss();
    if (ready) void AsyncStorage.setItem(key, JSON.stringify({ title, paragraphs })).catch(() => {});
    onClose();
  };
  const share = () => {
    if (!title.trim() || !paragraphs.some(p => p.text.trim()) || busy) return;
    Keyboard.dismiss();
    Alert.alert('Share document?', 'Share this document with the selected ' + (destination === 'course' ? 'course folder.' : 'channel.'), [
      { text: 'Cancel', style: 'cancel' }, { text: 'Share', onPress: () => { void (async () => {
        setBusy(true);
        try {
          const file = createFormattedDocument(runs(), title, kind);
          if (destination === 'course') await onSave(file, target);
          else await onShare(file, target, title.trim());
          await AsyncStorage.removeItem(key);
          setTitle(''); setParagraphs([blank()]); onClose();
          Alert.alert('Document shared', 'Your document has been added.');
        } catch (e: any) { Alert.alert('Could not share', e?.message || 'Try again.'); }
        finally { setBusy(false); }
      })(); } },
    ]);
  };
  const button = (label: string, onPress: () => void, selected = false) =>
    <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[s.button, raisedGlass, selected && s.selected]}>
      {!selected && <GlassFinish />}<Text style={[s.label, selected && s.white]}>{label}</Text>
    </Pressable>;
  const addParagraph = () => {
    const index = active + 1;
    setParagraphs(old => [...old.slice(0, index), { text: '', format: { ...current, heading: 0 } }, ...old.slice(index)]);
    setActive(index);
    setTimeout(() => inputs.current[index]?.focus(), 100);
  };
  return <Modal visible={visible} animationType="slide" onRequestClose={close}>
    <KeyboardAvoidingView style={s.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={s.row}><Text style={s.title}>Compose document</Text>{button('Done', () => Keyboard.dismiss())}{button('Close', close)}</View>
      <TextInput value={title} onChangeText={setTitle} placeholder="Document title" style={s.titleInput} maxLength={100} />
      {!preview && <>
        <View style={s.row}>
          {button('Bold', () => update({ bold: !current.bold }), current.bold)}
          {button('Italic', () => update({ italic: !current.italic }), current.italic)}
          {button('Underline', () => update({ underline: !current.underline }), current.underline)}
          {button('A−', () => update({ size: Math.max(8, current.size - 2), heading: 0 }))}
          {button('A+', () => update({ size: Math.min(36, current.size + 2), heading: 0 }))}
        </View>
        <View style={s.row}>{(['Arial', 'Georgia', 'Courier New'] as const).map(font => button(font, () => update({ font }), current.font === font))}</View>
        <View style={s.row}>{[0, 1, 2, 3].map(heading => button(heading ? 'H' + heading : 'Body', () => update({ heading }), current.heading === heading))}</View>
        <Text style={s.hint}>Styles apply to the active paragraph. Tap a paragraph to change its style.</Text>
      </>}
      <ScrollView style={s.paper} keyboardShouldPersistTaps="always" contentContainerStyle={{ padding: 12, gap: 8 }}>
        {ready && paragraphs.map((p, i) => preview
          ? <Text key={i} style={textStyle(p.format)}>{p.text || ' '}</Text>
          : <TextInput key={i} ref={el => { inputs.current[i] = el; }} multiline value={p.text}
              onFocus={() => setActive(i)} onChangeText={value => setParagraphs(old => old.map((v, j) => j === i ? { ...v, text: value } : v))}
              placeholder={i === 0 ? 'Write your document here…' : 'Paragraph'} style={[s.paragraph, textStyle(p.format), active === i && s.focused]} />)}
        {!preview && button('Add paragraph', addParagraph)}
      </ScrollView>
      <View style={s.row}>
        {button(preview ? 'Edit' : 'Preview', () => { Keyboard.dismiss(); setPreview(v => !v); })}
        {button('Word', () => setKind('docx'), kind === 'docx')}
        {button('PDF', () => setKind('pdf'), kind === 'pdf')}
      </View>
      <View style={s.row}>{(['course', 'chat'] as const).map(d => button(d === 'course' ? 'Notes folder' : 'Group chat', () => {
        setDestination(d); setTarget(d === 'course' ? course || Object.keys(C)[0] : 'general-chat');
      }, destination === d))}</View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={s.row}>
        {(destination === 'course' ? Object.keys(C) : channels.filter(c => c !== 'announcements' || canAnnounce)).map(c => button(c, () => setTarget(c), target === c))}
      </ScrollView>
      {button(busy ? 'Sharing…' : 'Share document', share, false)}
    </KeyboardAvoidingView>
  </Modal>;
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#eef3f8', padding: 15, paddingTop: Platform.OS === 'ios' ? 55 : 40, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5 },
  title: { flex: 1, color: '#253444', fontSize: 20, fontWeight: '800' },
  titleInput: { padding: 10, backgroundColor: 'white', borderRadius: 12, color: '#253444', fontSize: 16 },
  button: { minHeight: 36, paddingHorizontal: 10, borderRadius: 10, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center' },
  selected: { backgroundColor: 'rgba(165,195,227,0.72)', borderColor: '#F5FAFF' },
  label: { color: '#354b63', fontWeight: '700', fontSize: 12 },
  white: { color: '#253F5C', fontWeight: '800' },
  hint: { color: '#52677a', fontSize: 12 },
  paper: { flex: 1, minHeight: 80, backgroundColor: 'white', borderRadius: 14 },
  paragraph: { minHeight: 55, padding: 8, textAlignVertical: 'top', borderWidth: 1, borderColor: '#e2e8ef', borderRadius: 8 },
  focused: { borderColor: '#7191b0' },
});
