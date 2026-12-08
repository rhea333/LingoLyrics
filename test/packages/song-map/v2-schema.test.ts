import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  migratePoCMapToV2,
  validateSongMap,
  validateSongMapV2Structure,
  type SongMap,
  type SongMapV2,
  type V2MigrationDetails,
} from '@lingolyrics/song-map';

const fixture = join(__dirname, '../../../src/fixtures/songs/ja/poc-test-song.songmap.json');

function legacyMap(): SongMap {
  return JSON.parse(readFileSync(fixture, 'utf8')) as SongMap;
}

function migrationDetails(): V2MigrationDetails {
  return {
    difficulty: 'beginner',
    explicit: false,
    // Test-only measurement supplied by the caller, not inferred by migration.
    loudnessLufs: -16,
    lyricsRightsHolder: 'LingoLyrics team',
    audioRightsHolder: 'LingoLyrics team',
  };
}

function editableDraft(input: SongMap = legacyMap()) {
  return migratePoCMapToV2(input, migrationDetails());
}

describe('SRS-shaped song-map v2', () => {
  it('accepts a complete v2 example independently of migration', () => {
    const map: SongMapV2 = {
      schemaVersion: '2.0.0',
      metadata: {
        id: 'test-song',
        title: 'Test',
        artist: 'Team',
        language: 'ja',
        difficulty: 'beginner',
        explicit: false,
        audioPath: 'audio/test.wav',
        audioDuration: 10,
        loudness: -16,
        source: {
          lyrics: { origin: 'original', licenceType: 'MIT', rightsHolder: 'Team' },
          audio: { origin: 'generated', licenceType: 'CC0-1.0', rightsHolder: 'Team' },
        },
        published: false,
        exports: [{ date: '2026-12-08', creator: 'Creator', mapVersion: '2.0.0' }],
      },
      lines: [
        {
          lineId: 'l1',
          startTime: 0.25,
          endTime: 1.5,
          rawText: '猫',
          translatedText: 'cat',
          words: [
            {
              text: '猫',
              reading: 'ねこ',
              transliteration: 'neko',
              translation: 'cat',
              verified: true,
              startTime: 0.25,
              endTime: 1.5,
              startOffset: 0,
              endOffset: 1,
            },
          ],
        },
      ],
      annotations: [
        {
          target: { lineId: 'l1', wordStart: 0, wordEnd: 1 },
          translation: 'cat',
          note: 'Refers to the animal.',
          register: 'neutral',
          author: 'Author',
          reviewedBy: 'Reviewer',
        },
      ],
    };

    expect(validateSongMapV2Structure(map)).toEqual({ ok: true, map });
  });

  it('keeps the existing 1.x PoC fixture valid only under the v1 API', () => {
    const v1 = legacyMap();
    expect(validateSongMap(v1).ok).toBe(true);
    expect(validateSongMapV2Structure(v1).ok).toBe(false);
  });

  it('migrates millisecond timing into seconds without changing the source', () => {
    const v1 = legacyMap();
    const before = JSON.stringify(v1);
    const draft = editableDraft(v1);

    expect(validateSongMapV2Structure(draft).ok).toBe(true);
    expect(draft.schemaVersion).toBe('2.0.0');
    expect(draft.lines[0]).toMatchObject({ startTime: 2, endTime: 5.8 });
    expect(draft.metadata.audioDuration).toBe(84);
    expect(draft.metadata.published).toBe(false);
    expect(JSON.stringify(v1)).toBe(before);
  });

  it('does not invent word verification or missing translations', () => {
    const v1 = legacyMap();
    v1.lines[0]!.words = [
      { start: 0, end: 2, surface: '今日', reading: 'きょう', romaji: 'kyou', gloss: 'today' },
    ];
    const draft = editableDraft(v1);
    expect(draft.lines[0]!.words[0]).toEqual({
      text: '今日',
      reading: 'きょう',
      transliteration: 'kyou',
      translation: 'today',
      verified: false,
      startOffset: 0,
      endOffset: 2,
    });
    expect(draft.lines[0]!.translatedText).toBe('');
  });

  it('rejects invalid v1 timing before migration', () => {
    const v1 = legacyMap();
    v1.lines[0]!.endMs = v1.lines[0]!.startMs;
    expect(() => editableDraft(v1)).toThrow('Cannot migrate an invalid v1 song map');
  });

  it.each<[keyof V2MigrationDetails, unknown]>([
    ['difficulty', ''],
    ['difficulty', '   '],
    ['difficulty', null],
    ['explicit', undefined],
    ['explicit', 'false'],
    ['lyricsRightsHolder', ''],
    ['lyricsRightsHolder', undefined],
    ['audioRightsHolder', '   '],
    ['audioRightsHolder', 123],
    ['loudnessLufs', NaN],
    ['loudnessLufs', Infinity],
    ['loudnessLufs', -Infinity],
    ['loudnessLufs', '-16'],
  ])('rejects invalid migration metadata: %s = %p', (field, value) => {
    const details = { ...migrationDetails(), [field]: value };
    expect(() => migratePoCMapToV2(legacyMap(), details)).toThrow('Migration needs');
  });

  it('requires difficulty, source rights holders, and word verification flags', () => {
    const draft = editableDraft();
    const missingDifficulty = {
      ...draft,
      metadata: { ...draft.metadata, difficulty: undefined },
    };
    expect(validateSongMapV2Structure(missingDifficulty).ok).toBe(false);

    const missingRightsHolder = {
      ...draft,
      metadata: {
        ...draft.metadata,
        source: {
          ...draft.metadata.source,
          audio: { ...draft.metadata.source.audio, rightsHolder: undefined },
        },
      },
    };
    expect(validateSongMapV2Structure(missingRightsHolder).ok).toBe(false);

    const missingVerified = {
      ...draft,
      lines: [
        {
          ...draft.lines[0]!,
          words: [{ text: '今日', translation: 'today', verified: undefined }],
        },
        ...draft.lines.slice(1),
      ],
    };
    expect(validateSongMapV2Structure(missingVerified).ok).toBe(false);
  });

  it('allows annotations awaiting review, but requires the reviewer field', () => {
    const draft = editableDraft();
    const annotation = {
      target: { lineId: 'l01' },
      translation: 'rainy day',
      note: 'describes weather',
      author: 'author',
      reviewedBy: 'reviewer',
    };
    expect(validateSongMapV2Structure({ ...draft, annotations: [annotation] }).ok).toBe(true);
    expect(
      validateSongMapV2Structure({
        ...draft,
        annotations: [{ ...annotation, reviewedBy: '' }],
      }).ok,
    ).toBe(true);
    expect(
      validateSongMapV2Structure({
        ...draft,
        annotations: [{ ...annotation, reviewedBy: undefined }],
      }).ok,
    ).toBe(false);
  });

  it('requires paired optional word times', () => {
    const draft = editableDraft();
    const badWord = {
      ...draft,
      lines: [
        {
          ...draft.lines[0]!,
          words: [{ text: '今日', translation: 'today', verified: true, startTime: 2 }],
        },
        ...draft.lines.slice(1),
      ],
    };
    expect(validateSongMapV2Structure(badWord).ok).toBe(false);
  });

  it('rejects v1 version strings and unknown fields from the v2 contract', () => {
    const draft = editableDraft();
    expect(validateSongMapV2Structure({ ...draft, schemaVersion: '1.0.0' }).ok).toBe(false);
    expect(validateSongMapV2Structure({ ...draft, unexpected: true }).ok).toBe(false);
  });
});
