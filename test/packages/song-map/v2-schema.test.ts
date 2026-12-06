import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  migratePoCMapToV2,
  validateSongMap,
  validateSongMapV2Structure,
  type SongMap,
} from '@lingolyrics/song-map';

const fixture = join(__dirname, '../../../src/fixtures/songs/ja/poc-test-song.songmap.json');

function legacyMap(): SongMap {
  return JSON.parse(readFileSync(fixture, 'utf8')) as SongMap;
}

function editableDraft(input: SongMap = legacyMap()) {
  return migratePoCMapToV2(input, {
    difficulty: 'beginner',
    explicit: false,
    // Test-only measurement supplied by the caller, not inferred by migration.
    loudnessLufs: -16,
    lyricsRightsHolder: 'LingoLyrics team',
    audioRightsHolder: 'LingoLyrics team',
  });
}

describe('SRS-shaped song-map v2', () => {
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
    v1.lines[0]!.words = [{ start: 0, end: 2, surface: '今日', reading: 'きょう', gloss: 'today' }];
    const draft = migratePoCMapToV2(v1, {
      difficulty: 'beginner',
      explicit: false,
      loudnessLufs: -16,
      lyricsRightsHolder: 'LingoLyrics team',
      audioRightsHolder: 'LingoLyrics team',
    });
    expect(draft.lines[0]!.words[0]).toMatchObject({
      text: '今日',
      translation: 'today',
      verified: false,
      startOffset: 0,
      endOffset: 2,
    });
    expect(draft.lines[0]!.translatedText).toBe('');
  });

  it('requires explicit creator metadata and a real loudness input', () => {
    const input = {
      difficulty: 'beginner',
      explicit: false,
      loudnessLufs: -16,
      lyricsRightsHolder: 'LingoLyrics team',
      audioRightsHolder: 'LingoLyrics team',
    };
    expect(() => migratePoCMapToV2(legacyMap(), { ...input, loudnessLufs: NaN })).toThrow();
    expect(() => migratePoCMapToV2(legacyMap(), { ...input, lyricsRightsHolder: '' })).toThrow();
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

  it('requires complete annotation authorship and paired optional time fields', () => {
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
        annotations: [{ ...annotation, reviewedBy: undefined }],
      }).ok,
    ).toBe(false);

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
