import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Check, X } from 'lucide-react-native';
import { GlassFinish, raisedGlass } from './GlassSurface';
import type { RevisionCard, StudySession } from '../types';

type Question = { prompt: string; answer: string; choices: string[] };
function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
function makeQuestions(cards: RevisionCard[]): Question[] {
  const unique = [...new Map(cards.map(c => [c.question.trim().toLowerCase(), c])).values()];
  const answers = [...new Set(unique.map(c => c.answer.trim()))];
  if (answers.length < 2) return [];
  return shuffle(unique).slice(0, 10).map(card => ({
    prompt: card.question, answer: card.answer.trim(),
    choices: shuffle([card.answer.trim(), ...shuffle(answers.filter(a => a !== card.answer.trim())).slice(0, 3)]),
  }));
}
export function PracticeQuiz({ visible, course, cards, sessions, onClose, onComplete }: {
  visible: boolean; course: string; cards: RevisionCard[]; sessions: StudySession[];
  onClose: () => void; onComplete: (session: StudySession) => void;
}) {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [correct, setCorrect] = useState(0);
  const [finished, setFinished] = useState(false);
  const available = useMemo(() => cards.filter(c => c.course === course), [cards, course]);
  const recent = sessions.filter(s => s.course === course).slice().reverse().slice(0, 5);
  const current = questions[index];
  const start = () => { setQuestions(makeQuestions(available)); setIndex(0); setSelected(null); setCorrect(0); setFinished(false); };
  const close = () => { setQuestions([]); setFinished(false); setSelected(null); onClose(); };
  const choose = (answer: string) => {
    if (selected !== null || !current) return;
    setSelected(answer);
    if (answer === current.answer) setCorrect(n => n + 1);
  };
  const next = () => {
    if (selected === null) return;
    if (index + 1 < questions.length) { setIndex(index + 1); setSelected(null); }
    else {
      const now = new Date();
      onComplete({ id: now.getTime().toString() + Math.random().toString(36).slice(2), course, completedAt: now.toISOString(), correct, total: questions.length });
      setFinished(true);
    }
  };
  const button = (label: string, action: () => void) => <Pressable accessibilityRole="button" onPress={action} style={[s.button, raisedGlass]}><GlassFinish /><Text style={s.label}>{label}</Text></Pressable>;
  return <Modal visible={visible} animationType="slide" onRequestClose={close}><View style={s.page}>
    <View style={s.row}><View style={{ flex: 1 }}><Text style={s.title}>Practice quiz</Text><Text style={s.muted}>{course}</Text></View>
      <Pressable accessibilityLabel="Close quiz" onPress={close} style={[s.button, raisedGlass]}><GlassFinish /><X size={20} color="#31577d" /></Pressable></View>
    <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 25 }}>
      {finished ? <View style={[s.card, raisedGlass]}><GlassFinish /><Text style={s.title}>Quiz complete</Text><Text style={s.label}>{correct} of {questions.length} correct · {Math.round(correct / questions.length * 100)}%</Text>{button('Practice again', start)}</View>
      : current ? <View style={[s.card, raisedGlass]}><GlassFinish />
        <Text style={s.muted}>Question {index + 1} of {questions.length}</Text>
        <View style={s.track}><View style={[s.fill, { width: ((index + 1) / questions.length * 100) + '%' }]} /></View>
        <Text style={s.title}>{current.prompt}</Text>
        {current.choices.map((choice, i) => <Pressable key={i} accessibilityRole="button" disabled={selected !== null} onPress={() => choose(choice)}
          style={[s.choice, raisedGlass, selected !== null && choice === current.answer && { backgroundColor: '#d8f0df' }, selected === choice && choice !== current.answer && { backgroundColor: '#f8dfdf' }]}>
          {selected !== null && choice === current.answer && <Check size={16} color="#23834e" />}<Text style={[s.label, { flex: 1 }]}>{choice}</Text>
        </Pressable>)}
        {selected !== null && <><Text style={s.muted}>{selected === current.answer ? 'Correct' : 'Review the correct answer above.'}</Text>{button(index + 1 === questions.length ? 'Finish' : 'Next question', next)}</>}
      </View> : <View style={[s.card, raisedGlass]}><GlassFinish /><Text style={s.title}>Test your knowledge</Text>
        <Text style={s.muted}>Practice with up to 10 of your course flashcards. At least two distinct answers are needed to create choices.</Text>
        {new Set(available.map(c => c.answer.trim())).size >= 2 ? button('Start quiz', start) : <Text style={s.muted}>Add more revision cards first.</Text>}
      </View>}
      <Text style={s.title}>Recent results</Text>
      {recent.length === 0 ? <Text style={s.muted}>Completed quizzes will appear here.</Text> : recent.map(result => <View key={result.id} style={[s.card, raisedGlass]}><GlassFinish />
        <Text style={s.label}>{result.correct} / {result.total} correct · {Math.round(result.correct / result.total * 100)}%</Text>
        <Text style={s.muted}>{new Date(result.completedAt).toLocaleString()}</Text>
      </View>)}
    </ScrollView>
  </View></Modal>;
}
const s = StyleSheet.create({
  page: { flex: 1, padding: 20, paddingTop: 48, gap: 16, backgroundColor: '#eef3f8' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 20, fontWeight: '800', color: '#263f58' },
  muted: { fontSize: 13, color: '#52677a' },
  label: { fontSize: 15, fontWeight: '700', color: '#263f58' },
  card: { borderRadius: 18, padding: 15, gap: 12 },
  button: { alignSelf: 'flex-start', borderRadius: 14, padding: 10 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14 },
  track: { height: 6, borderRadius: 4, overflow: 'hidden', backgroundColor: '#d6e2ee' },
  fill: { height: 6, backgroundColor: '#52779d' },
});
