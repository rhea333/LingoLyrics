import Ajv2020, { type ErrorObject, type ValidateFunction } from 'ajv/dist/2020';
import schema from '../schema/song-map-v2.schema.json';
import type { SongMapV2 } from './types-v2';
import { checkJsonValue } from './json-limits';
import type {
  SongMapV2Error,
  SongMapV2Rule,
  SongMapAudioFacts,
  V2Result,
  V2ValidationPolicy,
  V2ValidationOptions,
} from './validation-v2-types';

export type { V2Result } from './validation-v2-types';

/** SRS IN11: allowed difference from the decoded audio duration, in seconds. */
export const AUDIO_DURATION_TOLERANCE_SECONDS = 1;

let checkSchema: ValidateFunction<SongMapV2> | undefined;

function getSchema(): ValidateFunction<SongMapV2> {
  checkSchema ??= new Ajv2020({ allErrors: true }).compile<SongMapV2>(schema);
  return checkSchema;
}

function schemaRule(path: string): SongMapV2Rule {
  if (path === '/schemaVersion') return 'V1';
  if (path === '/lines') return 'V2';
  if (/^\/lines\/\d+\/(startTime|endTime)$/.test(path)) return 'V3';
  if (/^\/lines\/\d+\/words\/\d+\/(startTime|endTime)$/.test(path)) return 'V5';
  if (/^\/lines\/\d+\/words\/\d+\/verified$/.test(path)) return 'V6';
  if (/^\/lines\/\d+\/words\/\d+\/(startOffset|endOffset)$/.test(path)) return 'WORD_OFFSETS';
  if (/^\/annotations\/\d+\/target(?:\/|$)/.test(path)) return 'ANNOTATION_TARGET';
  if (/^\/annotations\/\d+\/(translation|note|author)$/.test(path)) return 'V7';
  if (/^\/annotations\/\d+\/reviewedBy$/.test(path)) return 'IN5';
  if (path === '/metadata/audioPath' || path === '/metadata/audioDuration') return 'V8';
  return 'SCHEMA';
}

function asError(error: ErrorObject): SongMapV2Error {
  let path = error.instancePath;
  if (error.keyword === 'required' || error.keyword === 'dependentRequired') {
    const property = String(error.params.missingProperty).replace(/~/g, '~0').replace(/\//g, '~1');
    path += `/${property}`;
  }
  const rule = schemaRule(path);
  if (error.keyword === 'additionalProperties') {
    return {
      rule,
      path: path || '/',
      message: `unknown field "${String(error.params.additionalProperty)}"`,
    };
  }
  return { rule, path: path || '/', message: error.message ?? 'invalid' };
}

/** Bounded structural checks for editable drafts, not permission to export/play. */
export function validateSongMapV2Structure(data: unknown): V2Result {
  const errors = checkJsonValue(data);
  if (errors.length) return { ok: false, errors };
  const check = getSchema();
  if (!check(data)) {
    return { ok: false, errors: (check.errors ?? []).map(asError) };
  }
  return { ok: true, map: data };
}

// Portable, literal package paths. URI decoding and platform separators must not
// give the editor and learner different interpretations of the same reference.
function safeAudioPath(path: string): boolean {
  // eslint-disable-next-line no-control-regex -- Reject control characters in file references.
  const forbidden = /[\\:%?#\u0000-\u001f\u007f]/;
  return (
    path.trim() === path &&
    !forbidden.test(path) &&
    path.split('/').every((part) => part !== '' && part !== '.' && part !== '..')
  );
}

function normalizedName(name: string): string {
  return name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function checkContent(map: SongMapV2, options: V2ValidationPolicy): SongMapV2Error[] {
  const errors: SongMapV2Error[] = [];
  const add = (rule: SongMapV2Rule, path: string, message: string) => {
    errors.push({ rule, path, message });
  };

  if (
    !Array.isArray(options?.supportedMajorVersions) ||
    !options.supportedMajorVersions.includes(2)
  ) {
    add('V1', '/schemaVersion', 'schema major 2 is not enabled by this application');
  }

  const linesById = new Map<string, SongMapV2['lines'][number]>();
  map.lines.forEach((line, i) => {
    const at = `/lines/${i}`;
    if (!line.lineId.trim() || linesById.has(line.lineId)) {
      add('LINE_ID', `${at}/lineId`, 'line identifiers must be non-blank and unique');
    } else linesById.set(line.lineId, line);

    if (line.endTime <= line.startTime || line.endTime > map.metadata.audioDuration) {
      add('V3', `${at}/endTime`, 'line must start before it ends and stay inside the audio');
    }
    const previous = map.lines[i - 1];
    if (previous && line.startTime < previous.endTime) {
      add('V4', `${at}/startTime`, 'lines must be ordered and must not overlap');
    }
    // IN4 cannot be satisfied by dropping every word from a nonempty lyric line.
    if (!line.words.length) add('V6', `${at}/words`, 'line needs creator-verified words');
    let lastOffset = 0;
    line.words.forEach((word, j) => {
      const wordAt = `${at}/words/${j}`;
      if (
        word.startTime !== undefined &&
        word.endTime !== undefined &&
        (word.startTime < line.startTime ||
          word.endTime <= word.startTime ||
          word.endTime > line.endTime)
      ) {
        add('V5', `${wordAt}/endTime`, 'word times must be ordered and stay inside their line');
      }
      if (!word.verified)
        add('V6', `${wordAt}/verified`, 'word segmentation must be verified by a creator');
      if (word.startOffset !== undefined && word.endOffset !== undefined) {
        if (
          word.startOffset < lastOffset ||
          word.endOffset <= word.startOffset ||
          word.endOffset > line.rawText.length ||
          line.rawText.slice(word.startOffset, word.endOffset) !== word.text
        ) {
          add(
            'WORD_OFFSETS',
            wordAt,
            'word offsets must be ordered, non-overlapping, and match the line text',
          );
        }
        lastOffset = word.endOffset;
      }
    });
  });

  map.annotations.forEach((annotation, i) => {
    const at = `/annotations/${i}`;
    (['translation', 'note', 'author'] as const).forEach((field) => {
      if (!annotation[field].trim())
        add('V7', `${at}/${field}`, `annotation ${field} must not be blank`);
    });
    const line = linesById.get(annotation.target.lineId);
    const { wordStart, wordEnd } = annotation.target;
    if (
      !line ||
      (wordStart !== undefined &&
        wordEnd !== undefined &&
        (wordEnd <= wordStart || wordEnd > line.words.length))
    ) {
      add(
        'ANNOTATION_TARGET',
        `${at}/target`,
        'annotation must reference an existing line and a valid word range',
      );
    }
    if (map.metadata.published || options?.requirePublishable) {
      const reviewer = normalizedName(annotation.reviewedBy);
      if (!reviewer || reviewer === normalizedName(annotation.author)) {
        add(
          'IN5',
          `${at}/reviewedBy`,
          'publication requires a named reviewer other than the author',
        );
      }
    }
  });

  if (!safeAudioPath(map.metadata.audioPath)) {
    add('V8', '/metadata/audioPath', 'audio must use a literal relative path inside the package');
  }
  return errors;
}

function checkAudio(map: SongMapV2, audio: SongMapAudioFacts | undefined): SongMapV2Error[] {
  const errors: SongMapV2Error[] = [];
  const add = (rule: SongMapV2Rule, path: string, message: string) => {
    errors.push({ rule, path, message });
  };
  if (!audio || audio.path !== map.metadata.audioPath) {
    add(
      'V8',
      '/metadata/audioPath',
      'audio-probe facts are required for this exact audio reference',
    );
  } else {
    if (audio.containedInPackage !== true) {
      add('V8', '/metadata/audioPath', 'resolved audio must stay inside the package');
    }
    if (audio.exists !== true)
      add('V8', '/metadata/audioPath', 'referenced audio file does not exist');
    if (audio.decodable !== true)
      add('V8', '/metadata/audioPath', 'referenced audio file cannot be decoded');
    if (
      typeof audio.durationSeconds !== 'number' ||
      !Number.isFinite(audio.durationSeconds) ||
      audio.durationSeconds <= 0
    ) {
      add('V8', '/metadata/audioDuration', 'a positive finite decoded-audio duration is required');
    } else if (
      Math.abs(map.metadata.audioDuration - audio.durationSeconds) >
      AUDIO_DURATION_TOLERANCE_SECONDS
    ) {
      add(
        'V8',
        '/metadata/audioDuration',
        'map duration differs from decoded audio by more than 1 second',
      );
    }
  }

  return errors;
}

/** Internal pre-probe phase; not exported from the package and not audio validation. */
export function validateSongMapV2Content(data: unknown, options: V2ValidationPolicy): V2Result {
  const structure = validateSongMapV2Structure(data);
  if (!structure.ok) return structure;
  const errors = checkContent(structure.map, options);
  return errors.length ? { ok: false, errors } : structure;
}

/**
 * Shared SRS validator for v2 import and export. Host version policy and real
 * audio-probe facts are mandatory; missing evidence never counts as success.
 * V1 PoC validation remains available through validateSongMap.
 */
export function validateSongMapV2(data: unknown, options: V2ValidationOptions): V2Result {
  const structure = validateSongMapV2Structure(data);
  if (!structure.ok) return structure;
  const errors = [
    ...checkContent(structure.map, options),
    ...checkAudio(structure.map, options?.audio),
  ];
  return errors.length ? { ok: false, errors } : structure;
}
