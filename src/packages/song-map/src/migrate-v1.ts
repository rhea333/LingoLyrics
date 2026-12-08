import type { SongMap } from './types';
import type { SongMapV2 } from './types-v2';
import { validateSongMap } from './validate';

/** Information the v1 PoC map cannot provide. Must come from a creator. */
export interface V2MigrationDetails {
  difficulty: string;
  explicit: boolean;
  /** Actual measured audio loudness in LUFS, not a guessed default. */
  loudnessLufs: number;
  lyricsRightsHolder: string;
  audioRightsHolder: string;
}

/**
 * Convert a valid 1.x PoC map into an editable 2.x draft without guessing
 * rights ownership, verified segmentation, or translations.
 *
 * The returned map has published=false and cannot be considered ready for
 * export until creator review and validateSongMapV2 with real audio-probe facts.
 */
export function migratePoCMapToV2(source: SongMap, details: V2MigrationDetails): SongMapV2 {
  const checked = validateSongMap(source);
  if (!checked.ok) throw new Error('Cannot migrate an invalid v1 song map');

  if (
    !details ||
    typeof details.difficulty !== 'string' ||
    !details.difficulty.trim() ||
    typeof details.explicit !== 'boolean' ||
    typeof details.lyricsRightsHolder !== 'string' ||
    !details.lyricsRightsHolder.trim() ||
    typeof details.audioRightsHolder !== 'string' ||
    !details.audioRightsHolder.trim() ||
    !Number.isFinite(details.loudnessLufs)
  ) {
    throw new Error(
      'Migration needs a difficulty, explicit-content flag, rights holders, and finite measured loudness',
    );
  }

  return {
    schemaVersion: '2.0.0',
    metadata: {
      id: source.id,
      title: source.title,
      artist: source.artist,
      language: source.language,
      difficulty: details.difficulty,
      explicit: details.explicit,
      audioPath: source.audio.file,
      audioDuration: source.audio.durationMs / 1000,
      loudness: details.loudnessLufs,
      source: {
        lyrics: {
          origin: source.rights.lyrics.source,
          licenceType: source.rights.lyrics.license,
          rightsHolder: details.lyricsRightsHolder,
        },
        audio: {
          origin: source.rights.audio.source,
          licenceType: source.rights.audio.license,
          rightsHolder: details.audioRightsHolder,
        },
      },
      published: false,
      exports: [],
    },
    lines: source.lines.map((line) => ({
      lineId: line.id,
      startTime: line.startMs / 1000,
      endTime: line.endMs / 1000,
      rawText: line.text,
      translatedText: line.translation ?? '',
      words: (line.words ?? []).map((word) => ({
        text: word.surface,
        ...(word.reading === undefined ? {} : { reading: word.reading }),
        ...(word.romaji === undefined ? {} : { transliteration: word.romaji }),
        translation: word.gloss ?? '',
        verified: false,
        startOffset: word.start,
        endOffset: word.end,
      })),
    })),
    annotations: [],
  };
}
