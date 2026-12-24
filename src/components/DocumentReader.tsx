import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Check, ChevronLeft, ChevronRight, Minus, Pencil, Plus, StickyNote, X } from 'lucide-react-native';
import { supabase } from '../lib/supabase';
import { createAssistantDocument, createFormattedDocument, type TextRun } from '../lib/assistantDocuments';
import type { AssistantFile } from '../lib/assistantFiles';

export type ReaderFile = { name: string; mime: string; path: string; bucket: 'course-notes' | 'hub-attachments'; cohortId: string; courseKey?: string };
type Props = { file: ReaderFile | null; userId: string; onClose: () => void; onSaveCopy: (file: AssistantFile) => Promise<void> };

export function DocumentReader({ file, userId, onClose, onSaveCopy }: Props) {
  const [pages, setPages] = useState<string[]>([]);
  const [runs, setRuns] = useState<TextRun[]>([]);
  const [image, setImage] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(16);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [annotation, setAnnotation] = useState('');
  const [showNote, setShowNote] = useState(false);
  const [saved, setSaved] = useState(false);
  const key = file ? 'reader:' + userId + ':' + file.bucket + ':' + file.path : '';
  useEffect(() => {
    if (!file || !supabase) return;
    let active = true;
    setPages([]); setRuns([]); setImage(''); setPage(0); setError(''); setEditing(false); setShowNote(false); setAnnotation(''); setSaved(false); setLoading(true);
    const load = async () => {
      const local = await AsyncStorage.getItem(key).catch(() => null);
      const stored = local ? JSON.parse(local) : null;
      if (active && stored) { setAnnotation(stored.annotation || ''); setSaved(true); }
      if (Array.isArray(stored?.pages) && stored.pages.length) { if (active) { setPages(stored.pages); setRuns(stored.runs || []); } return; }
      if (file.mime.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(file.name)) {
        const { data, error: e } = await supabase!.storage.from(file.bucket).createSignedUrl(file.path, 3600);
        if (e || !data?.signedUrl) throw e || new Error('Image unavailable.');
        if (active) setImage(data.signedUrl);
      } else {
        const { data, error: e } = await supabase!.functions.invoke('document-reader', { body: { bucket: file.bucket, path: file.path, cohortId: file.cohortId } });
        if (e) throw e;
        if (!Array.isArray(data?.pages) || !data.pages.length) throw new Error('No readable text found. Scanned PDFs need OCR.');
        if (active) { setPages(Array.isArray(stored?.pages) ? stored.pages : data.pages); setRuns(Array.isArray(data.runs) ? data.runs : []); }
      }
    };
    void load().catch((e: any) => { if (active) setError(e?.message || 'Could not open document. Check your connection and reader setup.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [file, key]);
  const saveLocal = async () => {
    try { await AsyncStorage.setItem(key, JSON.stringify({ pages, runs, annotation })); setSaved(true); setEditing(false); setShowNote(false); }
    catch { Alert.alert('Could not save', 'Check device storage and try again.'); }
  };
  const saveCopy = () => {
    if (!file || !pages.length) return;
    Alert.alert('Share edited copy?', 'Create a new Word file in the original course folder?', [
      { text: 'Cancel', style: 'cancel' },
      ...(file.courseKey ? [{ text: 'Share copy', onPress: () => {
        const doc = runs.length ? createFormattedDocument(runs, file.name.replace(/\.[^.]+$/, ''), 'docx') : createAssistantDocument(pages.join('\n\n'), 'docx');
        doc.name = file.name.replace(/\.[^.]+$/, '') + '-edited.docx';
        void onSaveCopy(doc).then(() => Alert.alert('Copy shared', 'The edited Word copy was added to the course folder.')).catch((e: any) => Alert.alert('Could not share', e?.message));
      } }] : []),
    ]);
  };
  return <Modal visible={!!file} animationType="slide" onRequestClose={onClose}>
    <KeyboardAvoidingView style={s.page} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={s.row}><Text numberOfLines={2} style={s.title}>{file?.name}</Text><Pressable style={s.button} onPress={onClose}><X size={20} color="#30445a" /></Pressable></View>
      <View style={s.row}>
        {!image && <><Pressable style={s.button} onPress={() => setSize(n => Math.max(12, n - 2))}><Minus size={18} color="#30445a" /></Pressable><Pressable style={s.button} onPress={() => setSize(n => Math.min(30, n + 2))}><Plus size={18} color="#30445a" /></Pressable></>}
        <Pressable style={s.button} onPress={() => setShowNote(v => !v)}><StickyNote size={18} color="#30445a" /><Text style={s.label}>Note</Text></Pressable>
        {pages.length > 0 && <Pressable style={s.button} onPress={() => { if (editing) void saveLocal(); else setEditing(true); }}>{editing ? <Check size={18} color="#30445a" /> : <Pencil size={18} color="#30445a" />}<Text style={s.label}>{editing ? 'Save' : 'Edit copy'}</Text></Pressable>}
      </View>
      {showNote && <View style={s.note}><TextInput multiline value={annotation} onChangeText={setAnnotation} placeholder="Your private annotation" style={s.input} /><Pressable style={s.button} onPress={() => void saveLocal()}><Text style={s.label}>Save note</Text></Pressable></View>}
      {loading ? <ActivityIndicator /> : error ? <Text style={s.text}>{error}</Text> : <ScrollView style={s.paper} contentContainerStyle={{ padding: 16 }}>
        {image ? <Image source={{ uri: image }} resizeMode="contain" style={{ width: '100%', height: 440 }} /> : editing ?
          <TextInput multiline value={pages[page] || ''} onChangeText={value => { setPages(current => current.map((p, i) => i === page ? value : p)); setRuns([]); }} style={[s.input, { fontSize: size, minHeight: 200 }]} /> :
          runs.length > 0 ? <Text selectable style={s.text}>{runs.map((run, i) => {
            const f = run.format;
            return <Text key={i} style={{ fontFamily: f.font === 'Courier New' ? (Platform.OS === 'ios' ? 'Courier New' : 'monospace') : f.font === 'Georgia' ? (Platform.OS === 'ios' ? 'Georgia' : 'serif') : (Platform.OS === 'ios' ? 'Arial' : 'sans-serif'), fontSize: (f.heading ? [12, 24, 18, 14][f.heading] : f.size) * size / 16, fontWeight: f.bold || f.heading ? '700' : '400', fontStyle: f.italic ? 'italic' : 'normal', textDecorationLine: f.underline ? 'underline' : 'none' }}>{run.text}</Text>;
          })}</Text> : <Text selectable style={[s.text, { fontSize: size, lineHeight: size * 1.5 }]}>{pages[page] || 'No text on this page. It may be a scanned image.'}</Text>}
      </ScrollView>}
      {pages.length > 1 && <View style={s.row}><Pressable disabled={page === 0} style={s.button} onPress={() => setPage(p => p - 1)}><ChevronLeft size={18} color="#30445a" /></Pressable><Text style={s.label}>{page + 1} / {pages.length}</Text><Pressable disabled={page === pages.length - 1} style={s.button} onPress={() => setPage(p => p + 1)}><ChevronRight size={18} color="#30445a" /></Pressable></View>}
      {editing && file?.courseKey && <Pressable style={s.button} onPress={saveCopy}><Text style={s.label}>Share Word copy</Text></Pressable>}
      {saved && <Text style={s.label}>Personal changes saved on this device</Text>}
    </KeyboardAvoidingView>
  </Modal>;
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#eef3f8', padding: 16, paddingTop: Platform.OS === 'ios' ? 55 : 40, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9, flexWrap: 'wrap' },
  title: { flex: 1, fontSize: 19, fontWeight: '800', color: '#253444' },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 40, paddingHorizontal: 12, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.85)' },
  label: { color: '#35475b', fontWeight: '700' },
  paper: { flex: 1, backgroundColor: 'white', borderRadius: 18 },
  text: { color: '#253444', fontSize: 16 },
  input: { backgroundColor: 'white', borderRadius: 12, padding: 12, color: '#253444', textAlignVertical: 'top' },
  note: { gap: 6 },
});
