import type { Annotation, SongMap } from '@lingolyrics/song-map';
import type { Token } from '@lingolyrics/lang';

export type LessonSelection =
  { kind: 'line'; lineIndex: number } | { kind: 'word'; lineIndex: number; token: Token };

export interface LessonDetails {
  text: string;
  annotations: Annotation[];
  reading?: string;
  romaji?: string;
  baseForm?: string;
  translation?: string;
}

/** Resolves the map content associated with a learner's selected line or word. */
export function getLessonDetails(map: SongMap, selection: LessonSelection): LessonDetails | null {
  const line = map.lines[selection.lineIndex];
  if (!line) return null;

  const isWord = selection.kind === 'word';
  const token = isWord ? selection.token : undefined;
  const word = token
    ? line.words?.find(
        (candidate) => candidate.start === token.start && candidate.end === token.end,
      )
    : undefined;
  const annotations = (map.annotations ?? []).filter((annotation) => {
    if (annotation.target.lineId !== line.id) return false;
    const range = annotation.target.wordRange;
    if (!token) return range === undefined;
    return range?.start === token.start && range.end === token.end;
  });
  const translation = token ? (word?.translation ?? word?.gloss) : line.translation;

  const details: LessonDetails = {
    text: token?.surface ?? line.text,
    annotations,
  };
  const reading = word?.reading || token?.reading;
  const romaji = word?.romaji || token?.romaji;
  const baseForm = token?.baseForm;

  if (reading?.trim()) details.reading = reading;
  if (romaji?.trim()) details.romaji = romaji;
  if (baseForm?.trim()) details.baseForm = baseForm;
  if (translation?.trim()) details.translation = translation;

  return details;
}
