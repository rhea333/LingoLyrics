// r2: open the lesson, show each line as tappable words with romaji, time it
import type { Segmenter, Token } from '@lingolyrics/lang';
import type { SongMap } from '@lingolyrics/song-map';
import { useEffect, useRef, useState } from 'react';
import { Button, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { loadRnSegmenter, type DictTimings } from '../kuromoji-rn';
import { getLessonDetails, type LessonSelection } from '../lesson-details';

const READY_LIMIT_MS = 3000;
const DETAIL_RESPONSE_LIMIT_MS = 500;

// kept across screen visits, second open is the warm case
let cached: Promise<{ segmenter: Segmenter; timings: DictTimings }> | undefined;

type Lesson =
  | { phase: 'loading' }
  | { phase: 'error'; message: string }
  | { phase: 'ready'; lines: Token[][]; timings: DictTimings; segmentMs: number; warm: boolean };

export function R2Lesson({
  map,
  onSelect,
}: {
  map: SongMap;
  onSelect?: (token: Token, lineText: string) => void;
}) {
  // clock starts when the screen mounts
  const openedAt = useRef(performance.now());
  const selectionStartedAt = useRef<number | null>(null);
  const [lesson, setLesson] = useState<Lesson>({ phase: 'loading' });
  const [readyMs, setReadyMs] = useState<number | null>(null);
  const [selected, setSelected] = useState<LessonSelection | null>(null);

  useEffect(() => {
    const warm = cached !== undefined;
    cached ??= loadRnSegmenter();
    cached.then(
      ({ segmenter, timings }) => {
        const s0 = performance.now();
        const lines = map.lines.map((l) => segmenter.segment(l.text));
        setLesson({ phase: 'ready', lines, timings, segmentMs: performance.now() - s0, warm });
      },
      (e: unknown) => {
        cached = undefined;
        setLesson({ phase: 'error', message: String((e as Error).message ?? e) });
      },
    );
  }, [map]);

  // ready = first commit with words on screen, not just data in memory
  useEffect(() => {
    if (lesson.phase !== 'ready' || readyMs !== null) return;
    const ms = performance.now() - openedAt.current;
    setReadyMs(ms);
    console.log(
      `R2_LESSON_READY ${JSON.stringify({ readyMs: ms, warm: lesson.warm, ...lesson.timings, segmentMs: lesson.segmentMs })}`,
    );
  }, [lesson, readyMs]);

  const selectedDetails = selected ? getLessonDetails(map, selected) : null;

  useEffect(() => {
    if (!selectedDetails || selectionStartedAt.current === null) return;
    const responseMs = performance.now() - selectionStartedAt.current;
    selectionStartedAt.current = null;
    console.log(
      `FR7_DETAIL_RESPONSE ${JSON.stringify({
        responseMs,
        limitMs: DETAIL_RESPONSE_LIMIT_MS,
        pass: responseMs <= DETAIL_RESPONSE_LIMIT_MS,
      })}`,
    );
  }, [selected, selectedDetails]);

  if (lesson.phase === 'loading') return <Text>Loading dictionary…</Text>;
  if (lesson.phase === 'error')
    return <Text style={styles.bad}>Dictionary failed: {lesson.message}</Text>;

  const { timings } = lesson;
  const selectedWord = selected?.kind === 'word' ? selected : null;

  return (
    <View style={styles.root}>
      <Text style={styles.title}>R2 lesson</Text>
      {readyMs !== null ? (
        <Text style={readyMs <= READY_LIMIT_MS ? styles.good : styles.bad}>
          ready in {(readyMs / 1000).toFixed(2)} s ({lesson.warm ? 'warm' : 'cold'}) · limit 3 s
        </Text>
      ) : null}
      {!lesson.warm ? (
        <Text style={styles.small}>
          assets {timings.assetsMs.toFixed(0)} ms · build {timings.buildMs.toFixed(0)} ms (gunzip{' '}
          {timings.gunzipMs.toFixed(0)}) · segment {lesson.segmentMs.toFixed(0)} ms
        </Text>
      ) : null}
      {selectedDetails ? (
        <View style={styles.selected}>
          <Text style={styles.selectedTitle}>{selectedDetails.text}</Text>
          {selectedDetails.reading ? <Text>Reading: {selectedDetails.reading}</Text> : null}
          {selectedDetails.romaji ? <Text>Romaji: {selectedDetails.romaji}</Text> : null}
          {selectedDetails.baseForm ? (
            <Text>Dictionary form: {selectedDetails.baseForm}</Text>
          ) : null}
          {selectedDetails.translation ? (
            <Text>Translation: {selectedDetails.translation}</Text>
          ) : null}
          {selectedDetails.annotations.length > 0 ? (
            <Text>
              {selectedDetails.annotations
                .map(
                  (annotation) =>
                    `Context: ${annotation.note}${
                      annotation.register ? `\nRegister: ${annotation.register}` : ''
                    }`,
                )
                .join('\n')}
            </Text>
          ) : null}
          {selectedWord && onSelect ? (
            <Button
              title="Use this word in R3"
              onPress={() => onSelect(selectedWord.token, map.lines[selectedWord.lineIndex]!.text)}
            />
          ) : null}
        </View>
      ) : null}
      <ScrollView>
        {lesson.lines.map((tokens, i) => (
          <View key={map.lines[i]!.id}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Show details for line ${i + 1}`}
              style={[
                styles.lineDetailsButton,
                selected?.kind === 'line' && selected.lineIndex === i && styles.wordOn,
              ]}
              onPress={() => {
                selectionStartedAt.current = performance.now();
                setSelected({ kind: 'line', lineIndex: i });
              }}
            >
              <Text style={styles.lineDetailsText}>Line {i + 1} details</Text>
            </Pressable>
            <View style={styles.line}>
              {tokens.map((t) => (
                <Pressable
                  key={t.start}
                  accessibilityRole="button"
                  accessibilityLabel={`Show details for ${t.surface}`}
                  style={[
                    styles.word,
                    selected?.kind === 'word' &&
                      selected.lineIndex === i &&
                      selected.token.start === t.start &&
                      styles.wordOn,
                  ]}
                  onPress={() => {
                    selectionStartedAt.current = performance.now();
                    setSelected({ kind: 'word', lineIndex: i, token: t });
                    onSelect?.(t, map.lines[i]!.text);
                  }}
                >
                  <Text style={styles.surface}>{t.surface}</Text>
                  <Text style={styles.romaji}>{t.romaji}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: 8 },
  title: { fontSize: 20, fontWeight: '600' },
  good: { color: '#070' },
  bad: { color: '#a00' },
  small: { fontSize: 12, color: '#666' },
  selected: { padding: 6, gap: 6, backgroundColor: '#eef' },
  selectedTitle: { fontSize: 16, fontWeight: '600' },
  lineDetailsButton: { alignSelf: 'flex-start', paddingVertical: 2 },
  lineDetailsText: { fontSize: 12, color: '#555', textDecorationLine: 'underline' },
  line: { flexDirection: 'row', flexWrap: 'wrap', paddingVertical: 6 },
  word: { paddingHorizontal: 4, paddingVertical: 2, marginRight: 2, borderRadius: 4 },
  wordOn: { backgroundColor: '#ffe680' },
  surface: { fontSize: 18 },
  romaji: { fontSize: 11, color: '#666' },
});
