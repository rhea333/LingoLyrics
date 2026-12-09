import type { SongMap } from '@lingolyrics/song-map';
import type { Token } from '@lingolyrics/lang';
import { getLessonDetails } from '../../../src/apps/learner/src/lesson-details';

function mapWithDetails(): SongMap {
  return {
    schemaVersion: '1.1.0',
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
        text: '猫が好き',
        translation: 'I like cats',
        words: [
          {
            start: 0,
            end: 1,
            surface: '猫',
            reading: 'ネコ',
            translation: 'cat',
          },
        ],
      },
    ],
    annotations: [
      {
        target: { lineId: 'l1' },
        note: 'The line uses a casual expression.',
        author: 'A',
        reviewedBy: 'B',
      },
      {
        target: { lineId: 'l1', wordRange: { start: 0, end: 1 } },
        note: '猫 refers to a cat.',
        register: 'neutral',
        author: 'A',
        reviewedBy: 'B',
      },
    ],
  };
}

const catToken: Token = {
  surface: '猫',
  start: 0,
  end: 1,
  reading: 'ネコ',
  romaji: 'neko',
  pos: '名詞',
  baseForm: '猫',
};

describe('getLessonDetails', () => {
  it('resolves a selected Japanese word to its map translation and contextual note', () => {
    const result = getLessonDetails(mapWithDetails(), {
      kind: 'word',
      lineIndex: 0,
      token: catToken,
    });

    expect(result).toMatchObject({
      text: '猫',
      reading: 'ネコ',
      romaji: 'neko',
      baseForm: '猫',
      translation: 'cat',
      annotations: [{ note: '猫 refers to a cat.', register: 'neutral' }],
    });
  });

  it('resolves a selected line to its translation and line annotation', () => {
    const result = getLessonDetails(mapWithDetails(), { kind: 'line', lineIndex: 0 });

    expect(result).toMatchObject({
      text: '猫が好き',
      translation: 'I like cats',
      annotations: [{ note: 'The line uses a casual expression.' }],
    });
  });

  it('returns only available details when optional content is missing', () => {
    const map = mapWithDetails();
    delete map.lines[0]!.translation;
    delete map.lines[0]!.words;
    delete map.annotations;

    expect(getLessonDetails(map, { kind: 'line', lineIndex: 0 })).toEqual({
      text: '猫が好き',
      annotations: [],
    });
    expect(getLessonDetails(map, { kind: 'line', lineIndex: 2 })).toBeNull();
  });
});
