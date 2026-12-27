import React from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { ArrowUpRight, BookOpen, CircleCheck, FileText, FolderOpen, Layers, ListChecks, PenLine, Search, Sparkles, Trash2, Upload } from 'lucide-react-native';
import { GlassFinish, raisedGlass } from '../components/GlassSurface';
import { ActionButton } from '../components/ActionButton';
import { LinearGradient } from 'expo-linear-gradient';
import { C, folderPalette } from '../constants';
import { styles, blue } from '../styles';
import type { Note, Role } from '../types';


type Props = {
  notes: Note[]; activeCourse: string | null; onSetActiveCourse: (course: string | null) => void;
  resourceQuery: string; onSetResourceQuery: (query: string) => void;
  verifiedResourcesOnly: boolean; onSetVerifiedResourcesOnly: (value: (current: boolean) => boolean) => void;
  cohortId: string; uploadBusy: boolean; notesBusy: boolean; role: Role;
  onUpload: () => void; onOpen: (note: Note) => void; onVerify: (note: Note) => void; onAssistant: (course: string) => void;
  currentUserId: string; onDelete: (note: Note) => void;
  onCompose: () => void; onRevise: (course: string) => void; revisionCount: number; onQuiz: (course: string) => void;
};

export function NotesScreen({ notes, activeCourse, onSetActiveCourse, resourceQuery, onSetResourceQuery, verifiedResourcesOnly, onSetVerifiedResourcesOnly, uploadBusy, notesBusy, role, onUpload, onOpen, onVerify, onAssistant, currentUserId, onDelete, onCompose, onRevise, revisionCount, onQuiz }: Props) {
  const query = resourceQuery.trim().toLowerCase();
  const visibleCourses = Object.keys(C).filter(course => !query || course.toLowerCase().includes(query) || C[course as keyof typeof C].toLowerCase().includes(query) || notes.some(note => note.course_key === course && (note.title.toLowerCase().includes(query) || note.file_name.toLowerCase().includes(query))));
  if (!activeCourse) return <>
    <View style={styles.intro}><Text style={styles.eyebrow}>SHARED STUDY MATERIAL</Text><Text style={styles.pageTitle}>Course folders</Text><Text style={styles.muted}>Choose a course to browse or upload its class notes.</Text></View>
    <View style={[styles.resourceSearch, raisedGlass]}><GlassFinish /><Search size={18} color="#6F7E8D" /><TextInput value={resourceQuery} onChangeText={onSetResourceQuery} placeholder="Search courses and files" placeholderTextColor="#8895A3" style={styles.resourceSearchInput} /></View>
    {visibleCourses.length === 0 ? <View style={styles.card}><Text style={styles.muted}>No courses or files match “{resourceQuery}”.</Text></View> : visibleCourses.map(course => {
      const count = notes.filter(note => note.course_key === course).length;
      const tone = folderPalette[course];
      return <Pressable key={course} onPress={() => onSetActiveCourse(course)} style={[styles.folderTile, { backgroundColor: tone.bg, borderColor: tone.accent + '55' }]}>
        <View style={[styles.folderTab, { backgroundColor: tone.accent }]} />
        <View style={styles.folderTileTop}><LinearGradient colors={[tone.accent, tone.dark] as const} start={{ x: 0.1, y: 0 }} end={{ x: 1, y: 1 }} style={styles.folderGraphic}><FolderOpen size={27} color="white" strokeWidth={1.8} /></LinearGradient><View style={[styles.folderCount, { backgroundColor: 'rgba(255,255,255,0.72)' }]}><Text style={[styles.folderCountText, { color: tone.dark }]}>{count}</Text><Text style={[styles.folderCountLabel, { color: tone.dark }]}>{count === 1 ? 'FILE' : 'FILES'}</Text></View></View>
        <Text style={[styles.courseTag, { color: tone.dark }]}>{course}</Text><Text style={styles.folderTitle}>{C[course as keyof typeof C]}</Text><View style={styles.folderTileFooter}><Text style={[styles.folderOpenText, { color: tone.dark }]}>OPEN FOLDER</Text><ArrowUpRight size={18} color={tone.dark} strokeWidth={2.2} /></View>
      </Pressable>;
    })}
  </>;

  const courseNotes = notes.filter(note => note.course_key === activeCourse && (!query || note.title.toLowerCase().includes(query) || note.file_name.toLowerCase().includes(query)) && (!verifiedResourcesOnly || note.verified));
  return <>
    <View style={styles.intro}><Pressable onPress={() => onSetActiveCourse(null)}><Text style={styles.link}>‹  All courses</Text></Pressable><Text style={styles.eyebrow}>{activeCourse}</Text><Text style={styles.pageTitle}>{C[activeCourse as keyof typeof C]}</Text><Text style={styles.muted}>Files in this course folder are shared with your cohort.</Text></View>
    <View style={[styles.resourceSearch, raisedGlass]}><GlassFinish /><Search size={18} color="#6F7E8D" /><TextInput value={resourceQuery} onChangeText={onSetResourceQuery} placeholder="Search notes in this folder" placeholderTextColor="#8895A3" style={styles.resourceSearchInput} /></View>
    <View style={{ gap: 8, marginBottom: 16 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable accessibilityRole="button" onPress={() => onAssistant(activeCourse)} style={[styles.resourceFilter, raisedGlass, { flex: 1, alignSelf: 'stretch', marginBottom: 0 }]}><GlassFinish /><Sparkles size={16} color={blue} /><Text style={[styles.resourceFilterText, { flexShrink: 1 }]}>Study assistant</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={onCompose} style={[styles.resourceFilter, raisedGlass, { flex: 1, alignSelf: 'stretch', marginBottom: 0 }]}><GlassFinish /><PenLine size={16} color={blue} /><Text style={[styles.resourceFilterText, { flexShrink: 1 }]}>Compose document</Text></Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable accessibilityRole="button" onPress={() => onQuiz(activeCourse)} style={[styles.resourceFilter, raisedGlass, { flex: 1, alignSelf: 'stretch', marginBottom: 0 }]}><GlassFinish /><ListChecks size={16} color={blue} /><Text style={[styles.resourceFilterText, { flexShrink: 1 }]}>Practice quiz</Text></Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable accessibilityRole="button" onPress={() => onRevise(activeCourse)} style={[styles.resourceFilter, raisedGlass, { flex: 1, alignSelf: 'stretch', marginBottom: 0 }]}><GlassFinish /><Layers size={16} color={blue} /><Text style={[styles.resourceFilterText, { flexShrink: 1 }]}>Revision cards · {revisionCount} due</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: verifiedResourcesOnly }} onPress={() => onSetVerifiedResourcesOnly(value => !value)} style={[styles.resourceFilter, raisedGlass, verifiedResourcesOnly && styles.resourceFilterOn, { flex: 1, alignSelf: 'stretch', marginBottom: 0 }]}><GlassFinish /><CircleCheck size={15} color={verifiedResourcesOnly ? 'white' : blue} /><Text style={[styles.resourceFilterText, { flexShrink: 1 }, verifiedResourcesOnly && { color: 'white' }]}>{verifiedResourcesOnly ? 'Showing reviewed' : 'Filter reviewed'}</Text></Pressable>
      </View>
    </View>
    <View style={styles.between}><Text style={styles.sectionTitle}>Course notes</Text><Pressable disabled={uploadBusy} onPress={onUpload} style={[styles.sendButton, raisedGlass]}><GlassFinish /><View style={styles.inlineIconLabel}><Upload size={15} color={blue} /><Text style={styles.resourceFilterText}>{uploadBusy ? 'Uploading…' : 'Upload'}</Text></View></Pressable></View>
    <Text style={[styles.muted, { marginBottom: 12 }]}>PDF, Word, PowerPoint, text, JPG or PNG · up to 20 MB</Text>
    {notesBusy ? <Text style={styles.muted}>Loading notes…</Text> : courseNotes.length === 0 ? <View style={styles.card}><Text style={styles.muted}>{query || verifiedResourcesOnly ? 'No notes match these filters.' : 'This folder is empty. Upload the first note for ' + activeCourse + '.'}</Text></View> : courseNotes.map(note => <View key={note.id} style={[styles.card, raisedGlass, { padding: 0, marginBottom: 8 }]}>
      <GlassFinish />
      <Pressable accessibilityRole="button" accessibilityLabel={'Read ' + note.title} onPress={() => onOpen(note)} style={{ padding: 12, paddingRight: 45, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 48, height: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: '#dce9f4' }}>
          <FolderOpen size={28} color={blue} /><Text style={[styles.courseTag, { fontSize: 9 }]}>{note.file_name.split('.').pop()?.toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text numberOfLines={2} style={styles.cardTitle}>{note.title}</Text>
          <Text numberOfLines={1} style={styles.muted}>{note.file_name}</Text>
          <Text numberOfLines={1} style={styles.muted}>By {note.uploaded_by_name || 'Classmate'} · {new Date(note.created_at).toLocaleDateString([], { month: 'short', day: 'numeric' })}</Text>
        </View>
      </Pressable>
      {(note.uploaded_by === currentUserId || role === 'Cohort admin') && <Pressable accessibilityRole="button" accessibilityLabel={'Delete ' + note.title} hitSlop={6} onPress={() => onDelete(note)} style={{ position: 'absolute', right: 10, top: 10, width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: '#e9eaed' }}><Trash2 size={17} color="#963e3e" /></Pressable>}
      {(role !== 'Student' || note.verified) && <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingBottom: 10 }}>
        {role !== 'Student' ? <Pressable accessibilityRole="button" onPress={() => onVerify(note)} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 12, backgroundColor: '#e4edf4' }}>
          <CircleCheck size={14} color={blue} /><Text style={{ color: blue, fontSize: 12, fontWeight: '700' }}>{note.verified ? 'Remove review' : 'Mark reviewed'}</Text>
        </Pressable> : <View />}
        {note.verified && <View accessible accessibilityLabel="Reviewed" style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: '#d9f2e2', alignItems: 'center', justifyContent: 'center' }}><CircleCheck size={20} color="#23834e" strokeWidth={2.5} /></View>}
      </View>}
    </View>)}
  </>;
}
