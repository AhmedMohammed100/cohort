import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Check, Eye, Plus, Trash2, X } from 'lucide-react-native';
import { GlassFinish, raisedGlass } from './GlassSurface';
import { localDateKey } from '../constants';
import type { RevisionCard } from '../types';

type Props = { visible: boolean; course: string | null; cards: RevisionCard[]; onClose: () => void; onChange: (cards: RevisionCard[]) => void };
export function RevisionDeck({ visible, course, cards, onClose, onChange }: Props) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [creating, setCreating] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const today = localDateKey(new Date());
  const deck = cards.filter(card => card.course === course);
  const due = deck.filter(card => card.due <= today).sort((a, b) => a.due.localeCompare(b.due));
  const current = due.find(card => card.id === reviewId) || due[0];
  const close = () => { setCreating(false); setRevealed(false); setReviewId(null); setQuestion(''); setAnswer(''); onClose(); };
  const add = () => {
    if (!course || !question.trim() || !answer.trim()) return;
    onChange([...cards, { id: Date.now().toString() + Math.random().toString(36).slice(2), course, question: question.trim(), answer: answer.trim(), due: today, interval: 0 }]);
    setQuestion(''); setAnswer(''); setCreating(false); setRevealed(false);
  };
  const grade = (remembered: boolean) => {
    if (!current) return;
    const interval = remembered ? Math.min(30, Math.max(1, current.interval * 2)) : 0;
    const next = new Date(); next.setDate(next.getDate() + interval);
    const updated = { ...current, interval, due: localDateKey(next), reviewedAt: new Date().toISOString() };
    const other = due.find(card => card.id !== current.id);
    onChange(cards.map(card => card.id === current.id ? updated : card));
    setReviewId(other?.id || null); setRevealed(false);
  };
  const remove = (card: RevisionCard) => Alert.alert('Delete flashcard?', card.question, [
    { text: 'Cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { onChange(cards.filter(item => item.id !== card.id)); setRevealed(false); } },
  ]);
  const button = (label: string, action: () => void, icon?: React.ReactNode) => <Pressable accessibilityRole="button" onPress={action} style={[s.button, raisedGlass]}><GlassFinish />{icon}<Text style={s.label}>{label}</Text></Pressable>;
  return <Modal visible={visible} animationType="slide" onRequestClose={close}><KeyboardAvoidingView style={s.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={s.row}><View><Text style={s.title}>Revision cards</Text><Text style={s.muted}>{course} · {due.length} due today</Text></View>{button('Close', close, <X size={16} color="#31577d" />)}</View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14, paddingBottom: 30 }}>
      {button(creating ? 'Cancel new card' : 'New flashcard', () => { setCreating(!creating); setRevealed(false); }, <Plus size={16} color="#31577d" />)}
      {creating ? <View style={[s.card, raisedGlass]}><GlassFinish />
        <TextInput style={s.input} placeholder="Question or term" value={question} onChangeText={setQuestion} multiline maxLength={1000} />
        <TextInput style={s.input} placeholder="Answer or definition" value={answer} onChangeText={setAnswer} multiline maxLength={3000} />
        {button('Save card', add, <Check size={16} color="#31577d" />)}
      </View> : current ? <View style={[s.card, raisedGlass]}><GlassFinish />
        <Text style={s.muted}>REVIEW · QUESTION</Text><Text style={s.question}>{current.question}</Text>
        {revealed ? <><Text style={s.muted}>ANSWER</Text><Text style={s.answer}>{current.answer}</Text>
          <View style={s.row}>{button('Again', () => grade(false))}{button('Remembered', () => grade(true))}</View>
        </> : button('Show answer', () => setRevealed(true), <Eye size={16} color="#31577d" />)}
      </View> : <View style={[s.card, raisedGlass]}><GlassFinish /><Text style={s.question}>All caught up</Text><Text style={s.muted}>No cards are due today. Add a card or return on its next review date.</Text></View>}
      <Text style={s.title}>Your cards ({deck.length})</Text>
      {deck.map(card => <View key={card.id} style={[s.card, raisedGlass]}><GlassFinish /><View style={s.row}><View style={{ flex: 1 }}><Text style={s.label}>{card.question}</Text><Text style={s.muted}>Next review · {card.due}</Text></View>{button('Delete', () => remove(card), <Trash2 size={15} color="#31577d" />)}</View></View>)}
    </ScrollView>
  </KeyboardAvoidingView></Modal>;
}
const s = StyleSheet.create({
  page: { flex: 1, padding: 20, paddingTop: 48, gap: 16, backgroundColor: '#eef3f8' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  title: { fontSize: 22, fontWeight: '800', color: '#263f58' },
  muted: { fontSize: 13, color: '#52677a' },
  card: { borderRadius: 18, padding: 16, gap: 12 },
  button: { borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, alignSelf: 'flex-start' },
  label: { fontSize: 14, color: '#263f58', fontWeight: '700' },
  question: { fontSize: 20, fontWeight: '700', color: '#263f58' },
  answer: { fontSize: 16, color: '#263f58' },
  input: { backgroundColor: 'white', borderRadius: 12, padding: 12, color: '#263f58', minHeight: 48 },
});
