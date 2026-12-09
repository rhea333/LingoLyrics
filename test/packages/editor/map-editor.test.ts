import type { SongMap } from '@lingolyrics/song-map';
import {
  DRAFT_STORAGE_KEY,
  addAnnotation,
  addWordTranslation,
  findOccurrences,
  publishMap,
  restoreDraft,
  saveDraft,
  updateAnnotation,
  updateLineTranslation,
  updateWordTranslation,
} from '../../../src/apps/editor/src/map-editor';

function validMap(): SongMap {
  return {
    schemaVersion: '1.0.0',
    id: 'test-song',
    title: 'Test',
    artist: 'Team',
    language: 'ja',
    audio: { file: 'test.wav', durationMs: 10000 },
    rights: {
      lyrics: { license: 'MIT', source: 'team' },
      audio: { license: 'CC0-1.0', source: 'generated' },
    },
    lines: [
      {
        id: 'l1',
        startMs: 0,
        endMs: 4000,
        text: '今日は猫が好き',
      },
    ],
  };
}

function createStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
}

describe('song-map editor operations', () => {
  it('finds every exact Japanese substring occurrence', () => {
    expect(findOccurrences('猫と猫', '猫')).toEqual([0, 2]);
    expect(findOccurrences('猫', '犬')).toEqual([]);
  });

  it('edits line and word translations without changing Japanese text', () => {
    const map = validMap();
    const translatedLine = updateLineTranslation(map, 'l1', 'I like cats today.');
    const withWord = addWordTranslation(translatedLine, 'l1', '今日', 0, 'today');
    const updatedWord = updateWordTranslation(withWord, 'l1', 0, 2, 'this day');

    expect(updatedWord.lines[0]).toMatchObject({
      text: '今日は猫が好き',
      translation: 'I like cats today.',
      words: [{ start: 0, end: 2, surface: '今日', translation: 'this day' }],
    });
  });

  it('targets the selected occurrence and rejects overlapping word entries', () => {
    const map = validMap();
    const withWord = addWordTranslation(map, 'l1', '猫', 0, 'cat');
    expect(withWord.lines[0]!.words).toEqual([
      { start: 3, end: 4, surface: '猫', translation: 'cat' },
    ]);
    expect(() => addWordTranslation(withWord, 'l1', '今日は猫', 0, 'today')).toThrow(
      'overlaps an existing word entry',
    );
    expect(() => addWordTranslation(map, 'l1', '犬', 0, 'dog')).toThrow('appears in the lyric');
  });

  it('adds and edits contextual annotation content', () => {
    const map = validMap();
    const withNote = addAnnotation(map, {
      target: { lineId: 'l1', wordRange: { start: 0, end: 2 } },
      note: '今日 means today.',
      author: 'Creator',
    });
    const reviewed = updateAnnotation(withNote, 0, {
      note: '今日 means today in this context.',
      reviewedBy: 'Reviewer',
    });

    expect(reviewed.annotations?.[0]).toMatchObject({
      target: { lineId: 'l1', wordRange: { start: 0, end: 2 } },
      note: '今日 means today in this context.',
      author: 'Creator',
      reviewedBy: 'Reviewer',
    });
  });

  it('saves and restores draft content through browser-style storage', () => {
    const storage = createStorage();
    const map = addAnnotation(updateLineTranslation(validMap(), 'l1', 'I like cats.'), {
      target: { lineId: 'l1' },
      note: 'Japanese sentence context.',
      author: 'Creator',
    });
    const saved = saveDraft(map, storage);
    expect(saved.ok).toBe(true);
    expect(storage.getItem(DRAFT_STORAGE_KEY)).toContain('Japanese sentence context.');

    const reopened = restoreDraft(storage);
    expect(reopened).toMatchObject({
      ok: true,
      map: {
        lines: [{ translation: 'I like cats.' }],
        annotations: [{ note: 'Japanese sentence context.', author: 'Creator' }],
      },
    });
  });

  it('blocks publication without independent annotation review', () => {
    const map = addAnnotation(validMap(), {
      target: { lineId: 'l1' },
      note: 'Context',
      author: 'Creator',
    });
    expect(publishMap(map)).toMatchObject({
      ok: false,
      errors: ['/annotations/0/reviewedBy: published annotation needs a reviewer'],
    });

    const reviewed = updateAnnotation(map, 0, { reviewedBy: 'Independent reviewer' });
    expect(publishMap(reviewed)).toMatchObject({ ok: true, map: { published: true } });
  });
});
