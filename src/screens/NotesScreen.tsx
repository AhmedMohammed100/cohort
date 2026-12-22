import React from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { ArrowUpRight, CircleCheck, FileText, FolderOpen, PenLine, Search, Sparkles, Trash2, Upload } from 'lucide-react-native';
import { ActionButton } from '../components/ActionButton';
import { LinearGradient } from 'expo-linear-gradient';
import { C, folderPalette } from '../constants';
import { styles, blue } from '../styles';
import type { Note, Role } from '../types';
import { StatusPill } from './SharedUi';

type Props = {
  notes: Note[]; activeCourse: string | null; onSetActiveCourse: (course: string | null) => void;
  resourceQuery: string; onSetResourceQuery: (query: string) => void;
  verifiedResourcesOnly: boolean; onSetVerifiedResourcesOnly: (value: (current: boolean) => boolean) => void;
  cohortId: string; uploadBusy: boolean; notesBusy: boolean; role: Role;
  onUpload: () => void; onOpen: (note: Note) => void; onVerify: (note: Note) => void; onAssistant: (course: string) => void;
  currentUserId: string; onDelete: (note: Note) => void;
  onCompose: () => void;
};

export function NotesScreen({ notes, activeCourse, onSetActiveCourse, resourceQuery, onSetResourceQuery, verifiedResourcesOnly, onSetVerifiedResourcesOnly, uploadBusy, notesBusy, role, onUpload, onOpen, onVerify, onAssistant, currentUserId, onDelete, onCompose }: Props) {
  const query = resourceQuery.trim().toLowerCase();
  const visibleCourses = Object.keys(C).filter(course => !query || course.toLowerCase().includes(query) || C[course as keyof typeof C].toLowerCase().includes(query) || notes.some(note => note.course_key === course && (note.title.toLowerCase().includes(query) || note.file_name.toLowerCase().includes(query))));
  if (!activeCourse) return <>
    <View style={styles.intro}><Text style={styles.eyebrow}>SHARED STUDY MATERIAL</Text><Text style={styles.pageTitle}>Course folders</Text><Text style={styles.muted}>Choose a course to browse or upload its class notes.</Text></View>
    <View style={styles.resourceSearch}><Search size={18} color="#6F7E8D" /><TextInput value={resourceQuery} onChangeText={onSetResourceQuery} placeholder="Search courses and files" placeholderTextColor="#8895A3" style={styles.resourceSearchInput} /></View>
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
    <View style={styles.resourceSearch}><Search size={18} color="#6F7E8D" /><TextInput value={resourceQuery} onChangeText={onSetResourceQuery} placeholder="Search notes in this folder" placeholderTextColor="#8895A3" style={styles.resourceSearchInput} /></View>
    <Pressable accessibilityRole="button" onPress={() => onAssistant(activeCourse)} style={styles.resourceFilter}><Sparkles size={16} color={blue} /><Text style={styles.resourceFilterText}>Study assistant</Text></Pressable>
    <Pressable accessibilityRole="button" onPress={onCompose} style={styles.resourceFilter}><PenLine size={16} color={blue} /><Text style={styles.resourceFilterText}>Compose document</Text></Pressable>
    <Pressable accessibilityRole="button" onPress={() => onSetVerifiedResourcesOnly(value => !value)} style={[styles.resourceFilter, verifiedResourcesOnly && styles.resourceFilterOn]}><CircleCheck size={15} color={verifiedResourcesOnly ? 'white' : blue} /><Text style={[styles.resourceFilterText, verifiedResourcesOnly && { color: 'white' }]}>{verifiedResourcesOnly ? 'Showing reviewed only' : 'Filter reviewed notes'}</Text></Pressable>
    <View style={styles.between}><Text style={styles.sectionTitle}>Course notes</Text><Pressable disabled={uploadBusy} onPress={onUpload} style={styles.sendButton}><View style={styles.inlineIconLabel}><Upload size={15} color="white" /><Text style={styles.buttonText}>{uploadBusy ? 'Uploading…' : 'Upload'}</Text></View></Pressable></View>
    <Text style={[styles.muted, { marginBottom: 12 }]}>PDF, Word, PowerPoint, text, JPG or PNG · up to 20 MB</Text>
    {notesBusy ? <Text style={styles.muted}>Loading notes…</Text> : courseNotes.length === 0 ? <View style={styles.card}><Text style={styles.muted}>{query || verifiedResourcesOnly ? 'No notes match these filters.' : 'This folder is empty. Upload the first note for ' + activeCourse + '.'}</Text></View> : courseNotes.map(note => <View key={note.id} style={styles.card}>
      <View style={styles.between}><View style={{ flex: 1 }}><Text style={styles.courseTag}>{note.verified ? 'REVIEWED' : 'CLASS RESOURCE'}</Text><Text style={styles.cardTitle}>{note.title}</Text><Text style={styles.muted}>{note.file_name}</Text><Text style={styles.muted}>By {note.uploaded_by_name || 'Classmate'} · {new Date(note.created_at).toLocaleDateString([], { month: 'short', day: 'numeric' })} · {Math.max(1, Math.round(note.file_size / 1024))} KB</Text></View>{note.verified && <StatusPill label="Verified" color="green" />}</View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginTop: 8 }}>
        <ActionButton label="Read" icon={FileText} onPress={() => onOpen(note)} />
        {role !== 'Student' && <ActionButton label={note.verified ? 'Remove review' : 'Mark reviewed'} icon={CircleCheck} onPress={() => onVerify(note)} />}
        {(note.uploaded_by === currentUserId || role === 'Cohort admin') && <ActionButton label="Delete" icon={Trash2} danger onPress={() => onDelete(note)} />}
      </View>
    </View>)}
  </>;
}
