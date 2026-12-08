import {
  validateSongMapV2,
  validateSongMapV2Structure,
  parseSongMapV2,
  serializeSongMapV2,
  MAX_SONG_MAP_BYTES,
  MAX_SONG_MAP_DEPTH,
  type V2Result,
  type SongMapV2Rule,
  type SongMapAudioFacts,
} from '@lingolyrics/song-map';
import { validV2Map, v2Options, v2IOOptions } from './v2-fixture';

function expectRule(result: V2Result, rule: SongMapV2Rule, path?: string) {
  expect(result.ok).toBe(false);
  if (!result.ok) {
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          rule,
          ...(path === undefined ? {} : { path }),
          message: expect.any(String),
        }),
      ]),
    );
  }
}

describe('v2 validity and publication', () => {
  it('accepts a complete map satisfying V1–V8 without changing it', () => {
    const map = validV2Map();
    const before = structuredClone(map);
    expect(validateSongMapV2(map, v2Options())).toEqual({ ok: true, map });
    expect(map).toEqual(before);
  });

  it.each(['1.0.0', '3.0.0', '2', '2.0.0-beta'])(
    'V1 rejects unsupported/malformed version %s',
    (schemaVersion) => {
      expectRule(
        validateSongMapV2({ ...validV2Map(), schemaVersion }, v2Options()),
        'V1',
        '/schemaVersion',
      );
    },
  );

  it('V1 requires the host to explicitly enable v2', () => {
    expectRule(
      validateSongMapV2(validV2Map(), { ...v2Options(), supportedMajorVersions: [1] }),
      'V1',
    );
  });

  it('V1 names a missing version field', () => {
    const { schemaVersion, ...map } = validV2Map();
    expect(schemaVersion).toBeDefined();
    expectRule(validateSongMapV2(map, v2Options()), 'V1', '/schemaVersion');
  });

  it('V2 requires at least one line', () => {
    expectRule(validateSongMapV2({ ...validV2Map(), lines: [] }, v2Options()), 'V2', '/lines');
  });

  it.each([
    [-1, 1.5],
    [0.25, -1],
    [0.25, 0.25],
    [1, 0.5],
    [0.25, 10.01],
  ])('V3 rejects line bounds %p to %p', (startTime, endTime) => {
    const map = validV2Map();
    Object.assign(map.lines[0]!, { startTime, endTime });
    expectRule(validateSongMapV2(map, v2Options()), 'V3');
  });

  it('V3 accepts a line ending exactly at the audio duration', () => {
    const map = validV2Map();
    map.lines[1]!.endTime = map.metadata.audioDuration;
    expect(validateSongMapV2(map, v2Options()).ok).toBe(true);
  });

  it('V4 accepts touching lines and rejects overlap or reversed order', () => {
    const map = validV2Map();
    map.lines[1]!.startTime = map.lines[0]!.endTime;
    expect(validateSongMapV2(map, v2Options()).ok).toBe(true);
    map.lines[1]!.startTime -= 0.01;
    expectRule(validateSongMapV2(map, v2Options()), 'V4', '/lines/1/startTime');
    map.lines.reverse();
    expectRule(validateSongMapV2(map, v2Options()), 'V4');
  });

  it.each([
    [-1, 0.5],
    [0, 0.5],
    [0.5, 0.5],
    [1, 0.5],
    [0.25, 1.51],
  ])('V5 rejects word bounds %p to %p', (startTime, endTime) => {
    const map = validV2Map();
    Object.assign(map.lines[0]!.words[0]!, { startTime, endTime });
    expectRule(validateSongMapV2(map, v2Options()), 'V5');
  });

  it('V5 allows absent times or times matching the line bounds, but never half a pair', () => {
    const map = validV2Map();
    const word = map.lines[0]!.words[0]!;
    word.endTime = map.lines[0]!.endTime;
    expect(validateSongMapV2(map, v2Options()).ok).toBe(true);
    delete word.startTime;
    expectRule(validateSongMapV2(map, v2Options()), 'V5', '/lines/0/words/0/startTime');
    delete word.endTime;
    expect(validateSongMapV2(map, v2Options()).ok).toBe(true);
  });

  it('V6 rejects unverified words and empty segmentation', () => {
    const map = validV2Map();
    map.lines[0]!.words[0]!.verified = false;
    expectRule(validateSongMapV2(map, v2Options()), 'V6', '/lines/0/words/0/verified');
    map.lines[0]!.words = [];
    expectRule(validateSongMapV2(map, v2Options()), 'V6', '/lines/0/words');
  });

  it.each(['translation', 'note', 'author'] as const)('V7 rejects blank annotation %s', (field) => {
    const map = validV2Map();
    map.annotations[0]![field] = ' \t\n';
    expectRule(validateSongMapV2(map, v2Options()), 'V7', `/annotations/0/${field}`);
  });

  it('permits no annotations and permits an unpublished annotation awaiting review', () => {
    const map = validV2Map();
    map.annotations[0]!.reviewedBy = '';
    expect(validateSongMapV2(map, v2Options()).ok).toBe(true);
    expectRule(validateSongMapV2(map, { ...v2Options(), requirePublishable: true }), 'IN5');
    map.annotations = [];
    map.metadata.published = true;
    expect(validateSongMapV2(map, v2Options()).ok).toBe(true);
  });

  it.each(['', '   ', 'Author', '  AUTHOR ', 'Ａｕｔｈｏｒ'])(
    'IN5 rejects publication with reviewer %p',
    (reviewedBy) => {
      const map = validV2Map();
      map.metadata.published = true;
      map.annotations[0]!.reviewedBy = reviewedBy;
      expectRule(validateSongMapV2(map, v2Options()), 'IN5', '/annotations/0/reviewedBy');
    },
  );

  it('IN5 accepts publication with a distinct reviewer', () => {
    const map = validV2Map();
    map.metadata.published = true;
    expect(validateSongMapV2(map, v2Options()).ok).toBe(true);
    expect(validateSongMapV2(validV2Map(), { ...v2Options(), requirePublishable: true }).ok).toBe(
      true,
    );
  });

  it('reports all independent semantic failures with stable rule IDs and paths', () => {
    const map = validV2Map();
    map.lines[0]!.endTime = 0.1;
    map.lines[0]!.words[0]!.verified = false;
    map.annotations[0]!.note = '';
    map.annotations[0]!.reviewedBy = '';
    map.metadata.published = true;
    const result = validateSongMapV2(map, v2Options());
    expectRule(result, 'V3', '/lines/0/endTime');
    expectRule(result, 'V5', '/lines/0/words/0/endTime');
    expectRule(result, 'V6', '/lines/0/words/0/verified');
    expectRule(result, 'V7', '/annotations/0/note');
    expectRule(result, 'IN5', '/annotations/0/reviewedBy');
    expect(validateSongMapV2Structure(map).ok).toBe(true);
  });
});

describe('v2 references and text offsets', () => {
  it('rejects duplicate or blank line identifiers', () => {
    const map = validV2Map();
    map.lines[1]!.lineId = map.lines[0]!.lineId;
    expectRule(validateSongMapV2(map, v2Options()), 'LINE_ID');
    map.lines[1]!.lineId = ' ';
    expectRule(validateSongMapV2(map, v2Options()), 'LINE_ID');
  });

  it.each([
    [0, 0],
    [1, 5],
    [0, 2],
    [2, 3],
  ])('rejects incorrect offsets %p to %p', (startOffset, endOffset) => {
    const map = validV2Map();
    Object.assign(map.lines[0]!.words[1]!, { startOffset, endOffset });
    expectRule(validateSongMapV2(map, v2Options()), 'WORD_OFFSETS');
  });

  it('handles UTF-16 offsets for supplementary characters', () => {
    const map = validV2Map();
    map.lines[1]!.rawText = '🐈';
    map.lines[1]!.words = [
      { text: '🐈', translation: 'cat', verified: true, startOffset: 0, endOffset: 2 },
    ];
    expect(validateSongMapV2(map, v2Options()).ok).toBe(true);
    map.lines[1]!.words[0]!.endOffset = 1;
    expectRule(validateSongMapV2(map, v2Options()), 'WORD_OFFSETS');
  });

  it.each([
    [1, 1],
    [2, 1],
    [0, 4],
  ])('rejects invalid annotation word range %p to %p', (wordStart, wordEnd) => {
    const map = validV2Map();
    Object.assign(map.annotations[0]!.target, { wordStart, wordEnd });
    expectRule(validateSongMapV2(map, v2Options()), 'ANNOTATION_TARGET');
  });

  it('allows line annotations but rejects references to missing lines', () => {
    const map = validV2Map();
    map.annotations[0]!.target = { lineId: 'l2' };
    expect(validateSongMapV2(map, v2Options()).ok).toBe(true);
    map.annotations[0]!.target.lineId = 'missing';
    expectRule(validateSongMapV2(map, v2Options()), 'ANNOTATION_TARGET');
  });
});

describe('V8 audio references and probe facts', () => {
  it.each([
    '/tmp/test.wav',
    '../test.wav',
    'audio/../../test.wav',
    'audio/../test.wav',
    'https://example.com/test.wav',
    'file:///tmp/test.wav',
    '//host/test.wav',
    'C:/test.wav',
    'C:test.wav',
    '\\\\server\\test.wav',
    'audio\\test.wav',
    'audio/%2e%2e/test.wav',
    'audio/%252e%252e/test.wav',
    'audio/test.wav?x=1',
    'audio/test.wav#fragment',
    'audio/test.wav\0',
    'audio/test.wav\n',
    'audio//test.wav',
    'audio/./test.wav',
    ' audio/test.wav',
    'audio/',
  ])('rejects unsafe or ambiguous audio reference %p', (path) => {
    const map = validV2Map();
    map.metadata.audioPath = path;
    const options = v2Options();
    options.audio.path = path;
    expectRule(validateSongMapV2(map, options), 'V8', '/metadata/audioPath');
  });

  it('accepts literal Unicode and spaces within a package filename', () => {
    const map = validV2Map();
    map.metadata.audioPath = 'audio/猫の 歌.wav';
    const options = v2Options();
    options.audio.path = map.metadata.audioPath;
    expect(validateSongMapV2(map, options).ok).toBe(true);
  });

  it.each<Partial<SongMapAudioFacts>>([
    { exists: false },
    { decodable: false },
    { containedInPackage: false },
    { path: 'other.wav' },
    { durationSeconds: 0 },
    { durationSeconds: -1 },
    { durationSeconds: NaN },
    { durationSeconds: Infinity },
  ])('rejects failed or mismatched audio evidence %p', (override) => {
    const options = v2Options();
    options.audio = { ...options.audio, ...override };
    expectRule(validateSongMapV2(validV2Map(), options), 'V8');
  });

  it('rejects absent audio facts and absent decoded duration', () => {
    const options = v2Options();
    delete options.audio.durationSeconds;
    expectRule(validateSongMapV2(validV2Map(), options), 'V8');
    expectRule(
      validateSongMapV2(validV2Map(), {
        ...options,
        audio: undefined,
      } as unknown as typeof options),
      'V8',
    );
  });

  it.each([9, 10, 11])(
    'accepts decoded duration %p within the inclusive one-second tolerance',
    (durationSeconds) => {
      const options = v2Options();
      options.audio.durationSeconds = durationSeconds;
      expect(validateSongMapV2(validV2Map(), options).ok).toBe(true);
    },
  );

  it.each([8.99, 11.01])('rejects decoded duration %p outside tolerance', (durationSeconds) => {
    const options = v2Options();
    options.audio.durationSeconds = durationSeconds;
    expectRule(validateSongMapV2(validV2Map(), options), 'V8', '/metadata/audioDuration');
  });
});

describe('bounded JSON import and export', () => {
  it('exports a snapshot even if the editor changes the draft during audio probing', async () => {
    const map = validV2Map();
    const before = structuredClone(map);
    let finishProbe: ((facts: SongMapAudioFacts) => void) | undefined;
    const audio = new Promise<SongMapAudioFacts>((resolve) => {
      finishProbe = resolve;
    });
    const pending = serializeSongMapV2(map, {
      supportedMajorVersions: [2],
      probeAudio: () => audio,
    });
    map.lines[0]!.endTime = 0;
    expect(finishProbe).toBeDefined();
    finishProbe!(v2Options().audio);
    const result = await pending;
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.map).toEqual(before);
      expect(JSON.parse(result.json)).toEqual(before);
    }
    expect(map.lines[0]!.endTime).toBe(0);
  });

  it('exports and imports the same map through shared validation', async () => {
    const map = validV2Map();
    const before = structuredClone(map);
    const result = await serializeSongMapV2(map, v2IOOptions());
    expect(result.ok).toBe(true);
    if (result.ok)
      expect(await parseSongMapV2(result.json, v2IOOptions())).toEqual({ ok: true, map });
    expect(map).toEqual(before);
  });

  it('returns identical errors at both boundaries for every SRS validity rule', async () => {
    const cases = Array.from({ length: 8 }, () => validV2Map());
    cases[0]!.schemaVersion = '3.0.0';
    cases[1]!.lines = [];
    cases[2]!.lines[0]!.endTime = 0;
    cases[3]!.lines[1]!.startTime = 1;
    cases[4]!.lines[0]!.words[0]!.endTime = 2;
    cases[5]!.lines[0]!.words[0]!.verified = false;
    cases[6]!.annotations[0]!.note = '';
    cases[7]!.metadata.audioPath = '../audio.wav';
    await Promise.all(
      cases.map(async (map, i) => {
        const imported = await parseSongMapV2(JSON.stringify(map), v2IOOptions());
        const exported = await serializeSongMapV2(map, v2IOOptions());
        expectRule(imported, `V${i + 1}` as SongMapV2Rule);
        expect(exported).toEqual(imported);
      }),
    );
  });

  it.each(['{', '{"lines":', 'undefined', '{"x": 1,}', '"unterminated'])(
    'returns a JSON error for %p',
    async (text) => {
      expectRule(await parseSongMapV2(text, v2IOOptions()), 'JSON');
    },
  );

  it.each([null, 1, false, [], 'map'])(
    'rejects malformed shape %p without throwing',
    async (value) => {
      expect(validateSongMapV2(value, v2Options()).ok).toBe(false);
      expect((await parseSongMapV2(JSON.stringify(value), v2IOOptions())).ok).toBe(false);
    },
  );

  it('rejects cyclic, non-finite, non-JSON, sparse, and extremely large array inputs', async () => {
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    await Promise.all(
      [cyclic, NaN, Infinity, 1n, undefined, new Date(), new Array(2)].map(async (value) => {
        expectRule(await serializeSongMapV2(value, v2IOOptions()), 'JSON');
      }),
    );
    expectRule(await serializeSongMapV2(new Array(MAX_SONG_MAP_BYTES + 2), v2IOOptions()), 'V8');
  });

  it('does not execute getters or toJSON methods on draft objects', async () => {
    const getter = jest.fn(() => {
      throw new Error('must not run');
    });
    const map = validV2Map();
    Object.defineProperty(map.metadata, 'title', { get: getter, enumerable: true });
    expectRule(await serializeSongMapV2(map, v2IOOptions()), 'JSON');
    const custom = validV2Map();
    Object.defineProperty(custom, 'toJSON', { value: getter });
    expectRule(await serializeSongMapV2(custom, v2IOOptions()), 'JSON');
    expect(getter).not.toHaveBeenCalled();
  });

  it('checks UTF-8 size and nesting before invoking JSON.parse', async () => {
    const oversized = ' '.repeat(MAX_SONG_MAP_BYTES + 1);
    const tooDeep = `${'['.repeat(MAX_SONG_MAP_DEPTH + 1)}0${']'.repeat(MAX_SONG_MAP_DEPTH + 1)}`;
    const parse = jest.spyOn(JSON, 'parse');
    try {
      expectRule(await parseSongMapV2(oversized, v2IOOptions()), 'V8');
      expectRule(await parseSongMapV2(tooDeep, v2IOOptions()), 'V8');
      expect(parse).not.toHaveBeenCalled();
    } finally {
      parse.mockRestore();
    }
  });

  it('includes original JSON whitespace in the byte limit and accepts exactly 5 MB', async () => {
    const text = JSON.stringify(validV2Map());
    const atLimit = text + ' '.repeat(MAX_SONG_MAP_BYTES - Buffer.byteLength(text, 'utf8'));
    expect((await parseSongMapV2(atLimit, v2IOOptions())).ok).toBe(true);
    expectRule(await parseSongMapV2(`${atLimit} `, v2IOOptions()), 'V8');
  });

  it.each(['猫', '🐈'])('counts UTF-8 bytes rather than characters for %s', async (char) => {
    const map = validV2Map();
    map.metadata.title = char.repeat(
      Math.ceil(MAX_SONG_MAP_BYTES / Buffer.byteLength(char, 'utf8')),
    );
    const text = JSON.stringify(map);
    expect(text.length).toBeLessThan(MAX_SONG_MAP_BYTES);
    expectRule(await parseSongMapV2(text, v2IOOptions()), 'V8');
    expectRule(await serializeSongMapV2(map, v2IOOptions()), 'V8');
  });

  it('ignores braces, brackets, escaped quotes, and backslashes inside JSON strings', async () => {
    const map = validV2Map();
    map.annotations[0]!.note = '[{"\\'.repeat(100);
    expect((await parseSongMapV2(JSON.stringify(map), v2IOOptions())).ok).toBe(true);
  });

  it('accepts 32 container levels for the limit check and rejects 33, including object inputs', async () => {
    const atLimit = `${'['.repeat(MAX_SONG_MAP_DEPTH)}0${']'.repeat(MAX_SONG_MAP_DEPTH)}`;
    expectRule(await parseSongMapV2(atLimit, v2IOOptions()), 'SCHEMA');
    let deep: unknown = 0;
    for (let i = 0; i <= MAX_SONG_MAP_DEPTH; i += 1) deep = [deep];
    expectRule(validateSongMapV2(deep, v2Options()), 'V8');
  });

  it('probes the parsed reference only after version, content, and path checks pass', async () => {
    const probeAudio = jest.fn().mockResolvedValue(v2Options().audio);
    const options = { supportedMajorVersions: [2], probeAudio };
    const map = validV2Map();
    expect((await parseSongMapV2(JSON.stringify(map), options)).ok).toBe(true);
    expect(probeAudio).toHaveBeenCalledWith('audio/test.wav');
    probeAudio.mockClear();
    map.metadata.audioPath = '../outside.wav';
    expectRule(await parseSongMapV2(JSON.stringify(map), options), 'V8');
    expectRule(await serializeSongMapV2(map, options), 'V8');
    map.metadata.audioPath = 'audio/test.wav';
    map.lines[0]!.words[0]!.verified = false;
    expectRule(await serializeSongMapV2(map, options), 'V6');
    map.lines[0]!.words[0]!.verified = true;
    expectRule(
      await parseSongMapV2(JSON.stringify(map), { ...options, supportedMajorVersions: [1] }),
      'V1',
    );
    expect(probeAudio).not.toHaveBeenCalled();
  });

  it('converts failed probes and bad audio evidence into the same import/export errors', async () => {
    const map = validV2Map();
    const probeAudio = jest.fn().mockRejectedValue(new Error('permission denied'));
    const options = { supportedMajorVersions: [2], probeAudio };
    const imported = await parseSongMapV2(JSON.stringify(map), options);
    expectRule(imported, 'V8', '/metadata/audioPath');
    expect(await serializeSongMapV2(map, options)).toEqual(imported);
    probeAudio.mockResolvedValue({ ...v2Options().audio, durationSeconds: 20 });
    expectRule(await parseSongMapV2(JSON.stringify(map), options), 'V8', '/metadata/audioDuration');
    expectRule(await serializeSongMapV2(map, options), 'V8', '/metadata/audioDuration');
  });
});
