import type { SongMapV2, V2ValidationOptions, V2IOOptions } from '@lingolyrics/song-map';

/** Synthetic content and audio facts for validation tests, not measured production data. */
export function validV2Map(): SongMapV2 {
  return {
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
        rawText: '猫が好き',
        translatedText: 'I like cats',
        words: [
          {
            text: '猫',
            reading: 'ねこ',
            transliteration: 'neko',
            translation: 'cat',
            verified: true,
            startTime: 0.25,
            endTime: 0.5,
            startOffset: 0,
            endOffset: 1,
          },
          { text: 'が', translation: '', verified: true, startOffset: 1, endOffset: 2 },
          { text: '好き', translation: 'like', verified: true, startOffset: 2, endOffset: 4 },
        ],
      },
      {
        lineId: 'l2',
        startTime: 2,
        endTime: 3,
        rawText: '犬',
        translatedText: 'dog',
        words: [{ text: '犬', reading: 'いぬ', translation: 'dog', verified: true }],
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
}

export function v2Options(): V2ValidationOptions {
  return {
    supportedMajorVersions: [2],
    audio: {
      path: 'audio/test.wav',
      exists: true,
      decodable: true,
      containedInPackage: true,
      durationSeconds: 10,
    },
  };
}

export function v2IOOptions(): V2IOOptions {
  return { supportedMajorVersions: [2], probeAudio: () => v2Options().audio };
}
