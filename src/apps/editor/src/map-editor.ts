import { validateSongMap, type Annotation, type SongMap, type Word } from '@lingolyrics/song-map';

export const DRAFT_STORAGE_KEY = 'lingolyrics.song-map-editor.draft.v1';

export interface DraftStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export type RestoreDraftResult = { ok: true; map: SongMap | null } | { ok: false; message: string };

export type MapOperationResult = { ok: true; map: SongMap } | { ok: false; errors: string[] };

function asDraft(map: SongMap): SongMap {
  return map.published ? { ...map, published: false } : map;
}

export function findOccurrences(text: string, search: string): number[] {
  const term = search.trim();
  if (!term) return [];

  const occurrences: number[] = [];
  let from = 0;
  while (from <= text.length - term.length) {
    const index = text.indexOf(term, from);
    if (index < 0) break;
    occurrences.push(index);
    from = index + 1;
  }
  return occurrences;
}

export function updateLineTranslation(map: SongMap, lineId: string, translation: string): SongMap {
  return {
    ...asDraft(map),
    lines: map.lines.map((line) => (line.id === lineId ? { ...line, translation } : line)),
  };
}

export function updateWordTranslation(
  map: SongMap,
  lineId: string,
  start: number,
  end: number,
  translation: string,
): SongMap {
  return {
    ...asDraft(map),
    lines: map.lines.map((line) => {
      if (line.id !== lineId) return line;
      const words = line.words ?? [];
      if (!words.some((word) => word.start === start && word.end === end)) {
        throw new Error('The selected word is no longer present in this line.');
      }
      return {
        ...line,
        words: words.map((word) =>
          word.start === start && word.end === end ? { ...word, translation } : word,
        ),
      };
    }),
  };
}

export function addWordTranslation(
  map: SongMap,
  lineId: string,
  surface: string,
  occurrence: number,
  translation: string,
): SongMap {
  const line = map.lines.find((candidate) => candidate.id === lineId);
  if (!line) throw new Error(`Line "${lineId}" was not found.`);
  const start = findOccurrences(line.text, surface)[occurrence];
  if (start === undefined) throw new Error('Choose a word or phrase that appears in the lyric.');

  const normalizedSurface = surface.trim();
  const end = start + normalizedSurface.length;
  const words = line.words ?? [];
  const existing = words.find((word) => word.start === start && word.end === end);

  if (!existing && words.some((word) => word.start < end && word.end > start)) {
    throw new Error('This word overlaps an existing word entry.');
  }

  const nextWord: Word = existing
    ? { ...existing, translation }
    : { start, end, surface: normalizedSurface, translation };
  const nextWords = existing
    ? words.map((word) => (word.start === start && word.end === end ? nextWord : word))
    : [...words, nextWord].sort((a, b) => a.start - b.start);

  return {
    ...asDraft(map),
    lines: map.lines.map((candidate) =>
      candidate.id === lineId ? { ...candidate, words: nextWords } : candidate,
    ),
  };
}

export function addAnnotation(map: SongMap, annotation: Annotation): SongMap {
  return {
    ...asDraft(map),
    annotations: [...(map.annotations ?? []), annotation],
  };
}

export function updateAnnotation(
  map: SongMap,
  index: number,
  changes: Partial<Annotation>,
): SongMap {
  const annotations = map.annotations ?? [];
  if (!annotations[index]) throw new Error('The annotation is no longer present in this map.');
  return {
    ...asDraft(map),
    annotations: annotations.map((annotation, currentIndex) =>
      currentIndex === index ? { ...annotation, ...changes } : annotation,
    ),
  };
}

export function removeAnnotation(map: SongMap, index: number): SongMap {
  return {
    ...asDraft(map),
    annotations: (map.annotations ?? []).filter((_, currentIndex) => currentIndex !== index),
  };
}

export function saveDraft(map: SongMap, storage: DraftStorage): MapOperationResult {
  const draft = asDraft(map);
  const validation = validateSongMap(draft);
  if (!validation.ok) {
    return {
      ok: false,
      errors: validation.errors.map((error) => `${error.path}: ${error.message}`),
    };
  }
  storage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
  return { ok: true, map: draft };
}

export function restoreDraft(storage: DraftStorage): RestoreDraftResult {
  try {
    const serialized = storage.getItem(DRAFT_STORAGE_KEY);
    if (serialized === null) return { ok: true, map: null };
    const validation = validateSongMap(JSON.parse(serialized) as unknown);
    if (!validation.ok) {
      return {
        ok: false,
        message: `Saved draft is invalid: ${validation.errors.map((error) => error.message).join('; ')}`,
      };
    }
    return { ok: true, map: validation.map };
  } catch (error) {
    return {
      ok: false,
      message: `Could not restore saved draft: ${(error as Error).message}`,
    };
  }
}

export function publishMap(map: SongMap): MapOperationResult {
  const published = { ...map, published: true };
  const validation = validateSongMap(published);
  if (!validation.ok) {
    return {
      ok: false,
      errors: validation.errors.map((error) => `${error.path}: ${error.message}`),
    };
  }
  return { ok: true, map: published };
}
